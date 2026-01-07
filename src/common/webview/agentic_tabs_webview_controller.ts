import * as vscode from 'vscode';
import {
  AllFeaturesState,
  LanguageServerFeatureStateProvider,
} from '../language_server/language_server_feature_state_provider';
import { LsWebviewController, WebviewControllerProps } from './ls_webview_controller';

export interface AgenticTabsWebviewControllerProps extends WebviewControllerProps {
  featureStateProvider: LanguageServerFeatureStateProvider;
}

export class AgenticTabsWebviewController extends LsWebviewController {
  #featureStateProvider: LanguageServerFeatureStateProvider;

  #stateChangeDisposable?: vscode.Disposable;

  constructor(props: AgenticTabsWebviewControllerProps) {
    super(props);
    this.#featureStateProvider = props.featureStateProvider;
  }

  async resolveWebviewView(webviewView: vscode.WebviewView): Promise<void> {
    await super.resolveWebviewView(webviewView);

    // Subscribe to feature state changes
    this.#stateChangeDisposable = this.#featureStateProvider.onChange(state => {
      this.#updateTitle(state);
    });

    // Set up cleanup on disposal
    this.view?.onDidDispose(() => {
      this.#cleanupStateSubscription();
    });
  }

  #updateTitle(state: AllFeaturesState): void {
    if (!this.view) return;

    const { engagedChecks } = state.agent_platform_ga_rollout;

    if (engagedChecks.length === 0) {
      // This is a workaround. It's apparently not possible to dynamically change the whole title of a webview
      // so to address that we change the original title to exclude (Beta) label
      // and dynamically add it for cases when it's applicable
      this.view.title = '';
    } else {
      this.view.title = 'Beta';
    }
  }

  #cleanupStateSubscription(): void {
    if (this.#stateChangeDisposable) {
      this.#stateChangeDisposable.dispose();
      this.#stateChangeDisposable = undefined;
    }
  }
}
