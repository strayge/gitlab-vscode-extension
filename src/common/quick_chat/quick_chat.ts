import vscode from 'vscode';
import { v4 as uuidv4 } from 'uuid';
import { debounce } from 'lodash';
import { createActor } from 'xstate';
import { log } from '../log';
import { AiCompletionResponseMessageType } from '../api/graphql/ai_completion_response_channel';
import { GitLabPlatformManagerForChat } from '../chat/get_platform_manager_for_chat';
import {
  AiActionResponseType,
  ConversationType,
  GitLabChatApi,
  GitLabGID,
} from '../chat/gitlab_chat_api';
import {
  getActiveFileContext,
  getFileContext,
  GitLabChatFileContext,
} from '../chat/gitlab_chat_file_context';
import { AIContextManager } from '../chat/ai_context_manager';
import { SPECIAL_MESSAGES } from '../chat/constants';
import { doNotAwait } from '../utils/do_not_await';
import {
  FeatureFlag,
  getLocalFeatureFlagService,
} from '../feature_flags/local_feature_flag_service';
import { openAndShowDocument, provideCompletionItems } from './utils';
import {
  COMMAND_QUICK_CHAT_OPEN_TELEMETRY,
  COMMAND_QUICK_CHAT_MESSAGE_TELEMETRY,
  QUICK_CHAT_OPEN_TRIGGER,
  COMMAND_OPEN_QUICK_CHAT,
  COMMAND_SEND_QUICK_CHAT,
  COMMAND_SEND_QUICK_CHAT_DUPLICATE,
  COMMAND_OPEN_QUICK_CHAT_WITH_SHORTCUT,
  COMMAND_CLOSE_QUICK_CHAT,
  COMMAND_SHOW_AND_SEND_QUICK_CHAT_WITH_CONTEXT,
} from './constants';
import { FixWithDuoQuickChatActionProvider } from './code_actions/fix_with_duo_quick_chat_action_provider';
import { QuickChatHint } from './quick_chat_hint';
import { QuickChatResponseProcessor } from './response_processor';
import { QuickChatCommentThreadService } from './comment_thread_service';
import { DocumentStateMachine } from './document_state';
import { QuickChatStateMachine } from './quick_chat_state';
import { QuickChatGutterIcon } from './quick_chat_gutter_icon';

interface QuickChatMessageSentOptions {
  message: string;
}

export interface QuickChatOpenOptionsBase {
  trigger: QUICK_CHAT_OPEN_TRIGGER;
  message?: string;
}

export interface QuickChatOpenOptionsWithSelection extends QuickChatOpenOptionsBase {
  document: vscode.TextDocument;
  range: vscode.Range | vscode.Selection;
}

export interface QuickChatOpenOptionsWithoutSelection extends QuickChatOpenOptionsBase {
  document?: never;
  range?: never;
}

export type QuickChatOpenOptions =
  | QuickChatOpenOptionsWithSelection
  | QuickChatOpenOptionsWithoutSelection;

export class QuickChat {
  #api: GitLabChatApi;

  #commentThreadService: QuickChatCommentThreadService;

  #hint?: QuickChatHint;

  #gutterIcon: QuickChatGutterIcon;

  #responseProcessor: QuickChatResponseProcessor;

  #disposables: vscode.Disposable[] = [];

  #stateMachine = createActor(QuickChatStateMachine);

  #documentStateMachine = createActor(DocumentStateMachine);

  #threadId?: GitLabGID;

  constructor(
    manager: GitLabPlatformManagerForChat,
    aiContextManager: AIContextManager,
    commentThreadService: QuickChatCommentThreadService,
    gutterIcon: QuickChatGutterIcon,
    responseProcessor: QuickChatResponseProcessor,
  ) {
    this.#api = new GitLabChatApi(manager, [], aiContextManager);

    this.#commentThreadService = commentThreadService;
    this.#gutterIcon = gutterIcon;
    this.#hint = new QuickChatHint();
    this.#responseProcessor = responseProcessor;

    const handleSelectionChangeDebounced = debounce(
      (event: vscode.TextEditorSelectionChangeEvent) => {
        this.#commentThreadService.updateThreadSelection(
          event.textEditor.document.uri,
          event.textEditor,
        );
        this.#hint?.updateKeybindingHint(event);
      },
      100,
    );

    this.#stateMachine.start();
    this.#documentStateMachine.start();

    this.#disposables.push(
      this.#commentThreadService,
      this.#hint,
      this.#gutterIcon,

      // Registers a completion item provider for quick actions (e.g. /tests)
      vscode.languages.registerCompletionItemProvider(
        { scheme: 'comment', pattern: '**' },
        { provideCompletionItems },
        '/',
      ),

      vscode.languages.registerCodeActionsProvider(
        { scheme: 'file' }, // register for all languages
        new FixWithDuoQuickChatActionProvider(),
        { providedCodeActionKinds: FixWithDuoQuickChatActionProvider.providedCodeActionKinds },
      ),

      vscode.window.onDidChangeTextEditorSelection(handleSelectionChangeDebounced),

      vscode.workspace.onDidChangeConfiguration(() => {
        this.#hint?.onConfigChange();
      }),

      vscode.window.onDidChangeTextEditorVisibleRanges(async event => {
        const thread = this.#commentThreadService.getThread();
        if (thread && event.textEditor.document.uri === thread.uri) {
          this.#gutterIcon.toggleGutterIcon(thread);
          if (thread.collapsibleState === vscode.CommentThreadCollapsibleState.Expanded) {
            this.#stateMachine.send({ type: 'expandChat' });
          } else {
            this.#stateMachine.send({ type: 'collapseChat' });
          }
          // listening for changes in visible text ranges to sync open/close context state via mouse clicks
          await this.#createOrDestroyHint(event.textEditor.document.uri);
        }
      }),

      vscode.window.onDidChangeActiveTextEditor(async event => {
        this.#documentStateMachine.send({
          type: 'switchDocument',
          documentPath: event?.document.uri,
        });
        await this.#createOrDestroyHint(event?.document.uri);
      }),

      vscode.workspace.onDidChangeTextDocument(event => {
        const thread = this.#commentThreadService.getThread();
        if (event.document.uri !== thread?.uri) return;
        this.#commentThreadService.updateThreadRange(event.contentChanges[0]);
        this.#gutterIcon.toggleGutterIcon(thread);
      }),
      vscode.commands.registerCommand(COMMAND_OPEN_QUICK_CHAT, async () => {
        await this.show();
      }),
      vscode.commands.registerCommand(COMMAND_SEND_QUICK_CHAT, (reply: vscode.CommentReply) =>
        this.send(reply),
      ),
      vscode.commands.registerCommand(
        COMMAND_SEND_QUICK_CHAT_DUPLICATE,
        (reply: vscode.CommentReply) => this.send(reply),
      ),
      vscode.commands.registerCommand(COMMAND_OPEN_QUICK_CHAT_WITH_SHORTCUT, async () => {
        await this.show({ trigger: QUICK_CHAT_OPEN_TRIGGER.SHORTCUT });
      }),
      vscode.commands.registerCommand(
        COMMAND_SHOW_AND_SEND_QUICK_CHAT_WITH_CONTEXT,
        async (openOptions: QuickChatOpenOptions) => {
          await this.show(openOptions);
        },
      ),
      vscode.commands.registerCommand(COMMAND_CLOSE_QUICK_CHAT, async () => {
        this.#stateMachine.send({ type: 'collapseChat' });
        this.#commentThreadService.hideThread();
      }),
    );
  }

  async #createOrDestroyHint(editorUri: vscode.Uri | undefined) {
    const isExpanded = await this.#commentThreadService.setOpenInDocContext(editorUri);
    if (isExpanded) {
      this.#hint?.dispose();
      this.#hint = undefined;
    } else {
      this.#hint = this.#hint ?? new QuickChatHint();
    }
  }

  async show(context?: QuickChatOpenOptions) {
    this.#stateMachine.send({ type: 'triggerQuickChat' });
    this.#trackChatOpenTelemetry(context);
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const prompt = 'Ask a question or give an instruction...';
    const title = 'GitLab Duo Quick Chat';

    const message =
      context?.message ?? (await vscode.window.showInputBox({ placeHolder: prompt, title }));
    if (!message?.trim()) {
      this.#stateMachine.send({ type: 'closeQuickChat' });
      return;
    } // Exit if user cancels or input is empty

    await this.#clearChat();

    const range = context?.range ?? new vscode.Range(editor.selection.start, editor.selection.end);

    const document = context?.document ?? editor.document;

    const thread = this.#commentThreadService.createCommentThread(document.uri, range, prompt);
    await this.#commentThreadService.setLoadingContext(false);
    this.#gutterIcon.updateGutterIcon(editor, range.end);

    await this.send({ text: message, thread }, context);
  }

  async send(reply: vscode.CommentReply, openContext?: QuickChatOpenOptions) {
    this.#trackMessageSentTelemetry({ message: reply.text });
    const isHandled = await this.#tryHandleSpecialMessage(reply.text);
    if (isHandled) return;

    this.#stateMachine.send({ type: 'sendMessage' });

    this.#responseProcessor.init();

    this.#documentStateMachine.send({
      type: 'initialized',
      threadPath: reply.thread.uri,
    });

    this.#commentThreadService.addUserComment(reply.text);
    // shows 'GitLab Duo Chat is finding an answer' loading message
    this.#commentThreadService.addLoaderComment();

    let fileContext: GitLabChatFileContext | undefined;
    if (openContext?.document && openContext?.range) {
      fileContext = getFileContext(openContext.document, openContext.range);
    } else {
      fileContext = getActiveFileContext();
    }

    const subscriptionId = uuidv4();
    await this.#commentThreadService.setLoadingContext(true); // disables the 'Send' button
    await this.#api.subscribeToUpdates(this.#subscriptionUpdateHandler.bind(this), subscriptionId);
    const result = await this.#submitQuestion(reply, subscriptionId, fileContext).catch(
      async error => {
        this.#stateMachine.send({ type: 'errorOccurred' });
        log.error(error);
      },
    );
    this.#stateMachine.send({ type: 'receiveResponse' });
    if (result?.aiAction?.threadId) {
      this.#threadId = result?.aiAction?.threadId;
    }
  }

  async #submitQuestion(
    reply: vscode.CommentReply,
    subId: string,
    fileContext?: GitLabChatFileContext,
  ): Promise<AiActionResponseType> {
    await openAndShowDocument(reply.thread.uri);
    return this.#api.processNewUserPrompt(
      reply.text,
      subId,
      fileContext,
      undefined,
      ConversationType.DUO_QUICK_CHAT,
      this.#threadId,
    );
  }

  async #subscriptionUpdateHandler(data: AiCompletionResponseMessageType) {
    this.#commentThreadService.removeLoaderComment();
    this.#commentThreadService.addResponseComment(this.#responseProcessor.getResponse());
    this.#responseProcessor.processUpdate(data);
    this.#commentThreadService.refreshComments();
    await this.#commentThreadService.setLoadingContext(false);
  }

  async #tryHandleSpecialMessage(text: string) {
    switch (text.trim().toLowerCase()) {
      case SPECIAL_MESSAGES.CLEAR:
        this.#stateMachine.send({ type: 'executeSpecialCommand', command: SPECIAL_MESSAGES.CLEAR });
        await this.#clearChat();
        return true;
      case SPECIAL_MESSAGES.RESET:
        this.#stateMachine.send({ type: 'executeSpecialCommand', command: SPECIAL_MESSAGES.RESET });
        await this.#resetChat();
        return true;
      default:
        // Not a special message
        return false;
    }
  }

  async #clearChat() {
    await this.#commentThreadService.setLoadingContext(false);
    this.#commentThreadService.clearComments();
    this.#api.clearChat(this.#threadId).catch(log.error);
    this.#threadId = undefined;
    // FIXME: ensure input is focused once we have added this capability: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1595
  }

  async #resetChat() {
    await this.#commentThreadService.setLoadingContext(false);
    this.#commentThreadService.addResetComment();
    const response = await this.#api.resetChat(this.#threadId);
    this.#threadId = undefined;
    return response;
    // FIXME: ensure input is focused once we have added this capability: https://gitlab.com/gitlab-org/gitlab-vscode-extension/-/issues/1595
  }

  #trackChatOpenTelemetry(context?: QuickChatOpenOptions) {
    if (!getLocalFeatureFlagService().isEnabled(FeatureFlag.LanguageServer)) return;

    doNotAwait(
      vscode.commands.executeCommand(COMMAND_QUICK_CHAT_OPEN_TELEMETRY, {
        trigger:
          context?.trigger === QUICK_CHAT_OPEN_TRIGGER.SHORTCUT
            ? QUICK_CHAT_OPEN_TRIGGER.SHORTCUT
            : QUICK_CHAT_OPEN_TRIGGER.CLICK,
      }),
    );
  }

  #trackMessageSentTelemetry(context: QuickChatMessageSentOptions) {
    if (!getLocalFeatureFlagService().isEnabled(FeatureFlag.LanguageServer)) return;

    doNotAwait(
      vscode.commands.executeCommand(COMMAND_QUICK_CHAT_MESSAGE_TELEMETRY, {
        message: context.message,
      }),
    );
  }

  dispose() {
    this.#disposables.forEach(disposable => disposable?.dispose());
  }
}
