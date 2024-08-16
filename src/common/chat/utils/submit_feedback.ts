import * as vscode from 'vscode';
import { Snowplow } from '../../snowplow/snowplow';
import { GitLabEnvironment } from '../get_platform_manager_for_chat';

const GITLAB_STANDARD_SCHEMA_URL = 'iglu:com.gitlab/gitlab_standard/jsonschema/1-0-9';
const IDE_EXTENSION_VERSION_SCHEMA_URL = 'iglu:com.gitlab/ide_extension_version/jsonschema/1-0-0';

function buildStandardContext(
  improveWhat: string | null,
  didWhat: string | null,
  gitlabEnvironment: GitLabEnvironment,
) {
  return {
    schema: GITLAB_STANDARD_SCHEMA_URL,
    data: {
      source: 'gitlab-vscode',
      extra: {
        improveWhat,
        didWhat,
      },
      environment: gitlabEnvironment,
    },
  };
}

function buildIdeExtensionContext() {
  const extension = vscode.extensions.getExtension('Gitlab.gitlab-workflow');

  return {
    schema: IDE_EXTENSION_VERSION_SCHEMA_URL,
    data: {
      ide_name: 'Visual Studio Code',
      ide_vendor: 'Microsoft Corporation',
      ide_version: vscode.version,
      extension_name: 'GitLab Workflow',
      extension_version: extension?.packageJSON?.version,
    },
  };
}

export type SubmitFeedbackParams = {
  improveWhat: string | null;
  didWhat: string | null;
  feedbackChoices: string[] | null;
  gitlabEnvironment: GitLabEnvironment;
};

export const submitFeedback = async ({
  didWhat,
  improveWhat,
  feedbackChoices,
  gitlabEnvironment,
}: SubmitFeedbackParams) => {
  const hasFeedback = Boolean(didWhat) || Boolean(improveWhat) || Boolean(feedbackChoices?.length);

  if (!hasFeedback) {
    return;
  }

  const standardContext = buildStandardContext(improveWhat, didWhat, gitlabEnvironment);

  const ideExtensionVersion = buildIdeExtensionContext();

  await Snowplow.getInstance().trackStructEvent(
    {
      category: 'ask_gitlab_chat',
      action: 'click_button',
      label: 'response_feedback',
      property: feedbackChoices?.join(','),
    },
    [standardContext, ideExtensionVersion],
  );
};
