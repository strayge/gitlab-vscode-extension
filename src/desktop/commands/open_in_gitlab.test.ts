import * as vscode from 'vscode';
import { mr, mrVersion, pipeline, job, issue, projectInRepository } from '../test_utils/entities';
import { IssueItem } from '../tree_view/items/issue_item';
import { MrItemModel } from '../tree_view/items/mr_item_model';
import { PipelineItemModel } from '../tree_view/items/pipeline_item_model';
import { JobItemModel } from '../tree_view/items/job_item_model';
import { MrDiscussionRowItem } from '../tree_view/items/mr_discussion_row_item';
import { ChangedFileItem } from '../tree_view/items/changed_file_item';
import { ChangedFolderItem } from '../tree_view/items/changed_folder_item';
import { discussionOnDiff } from '../../../test/integration/fixtures/graphql/discussions';
import { toReviewUri } from '../review/review_uri';
import { openInGitLab, copyLinkToClipboard } from './open_in_gitlab';
import * as openers from './openers';
import { DISCUSSION_STATE_NONE } from '../constants';
import { diffFile } from '../test_utils/entities';

const openUrlSpy = jest.spyOn(openers, 'openUrl');

describe('open in gitlab command', () => {
  it('correctly opens issue', async () => {
    const issueItem = new IssueItem(issue, '');
    await openInGitLab(issueItem);
    expect(openUrlSpy).toHaveBeenCalledWith(issue.web_url);
  });

  it('correctly opens mr', async () => {
    const mrModel = new MrItemModel(mr, projectInRepository);
    await openInGitLab(mrModel);
    expect(openUrlSpy).toHaveBeenCalledWith(mr.web_url);
  });

  it('correctly opens pipeline', async () => {
    const pipelineModel = new PipelineItemModel(projectInRepository, pipeline, [job]);
    await openInGitLab(pipelineModel);
    expect(openUrlSpy).toHaveBeenCalledWith(pipeline.web_url);
  });

  it('correctly opens job', async () => {
    const jobModel = new JobItemModel(projectInRepository, job);
    await openInGitLab(jobModel);
    expect(openUrlSpy).toHaveBeenCalledWith(job.web_url);
  });

  it('correctly opens MR discussion row', async () => {
    const baseFileUri = toReviewUri({
      repositoryRoot: projectInRepository.pointer.repository.rootFsPath,
      projectId: mr.project_id,
      mrId: mr.id,
      path: 'old_file.js',
      exists: true,
      commit: 'base',
      changeType: 'modified',
    });
    const headFileUri = toReviewUri({
      repositoryRoot: projectInRepository.pointer.repository.rootFsPath,
      projectId: mr.project_id,
      mrId: mr.id,
      path: 'new_file.js',
      exists: true,
      commit: 'head',
      changeType: 'modified',
    });
    const discussionItem = new MrDiscussionRowItem(
      mr,
      'new_file.js',
      discussionOnDiff as never,
      baseFileUri,
      headFileUri,
    );

    await openInGitLab(discussionItem);

    expect(openUrlSpy).toHaveBeenCalledWith(discussionOnDiff.notes.nodes[0].url);
  });

  it('correctly copies issue link', async () => {
    const issueItem = new IssueItem(issue, '');
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');
    await copyLinkToClipboard(issueItem);
    expect(clipboardSpy).toHaveBeenCalledWith(issue.web_url);
  });

  it('correctly copies mr link', async () => {
    const mrModel = new MrItemModel(mr, projectInRepository);
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');
    await copyLinkToClipboard(mrModel);
    expect(clipboardSpy).toHaveBeenCalledWith(mr.web_url);
  });

  it('correctly copies pipeline link', async () => {
    const pipelineModel = new PipelineItemModel(projectInRepository, pipeline, [job]);
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');
    await copyLinkToClipboard(pipelineModel);
    expect(clipboardSpy).toHaveBeenCalledWith(pipeline.web_url);
  });

  it('correctly copies issue link', async () => {
    const jobModel = new JobItemModel(projectInRepository, job);
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');
    await copyLinkToClipboard(jobModel);
    expect(clipboardSpy).toHaveBeenCalledWith(job.web_url);
  });

  it('correctly opens changed file in GitLab changes view', async () => {
    const item = new ChangedFileItem(
      mr,
      mrVersion,
      { ...diffFile, file_hash: 'abc123', old_path: 'a.py', new_path: 'a.py' },
      '/repo',
      () => DISCUSSION_STATE_NONE,
    );

    await openInGitLab(item);

    expect(openUrlSpy).toHaveBeenCalledWith(`${mr.web_url}/diffs?file=abc123`);
  });

  it('correctly copies changed file link to clipboard', async () => {
    const item = new ChangedFileItem(
      mr,
      mrVersion,
      { ...diffFile, file_hash: 'abc123', old_path: 'a.py', new_path: 'a.py' },
      '/repo',
      () => DISCUSSION_STATE_NONE,
    );
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');

    await copyLinkToClipboard(item);

    expect(clipboardSpy).toHaveBeenCalledWith(`${mr.web_url}/diffs?file=abc123`);
  });

  it('copies folder path when leaked open in GitLab runs on a folder item', async () => {
    const fileItem = new ChangedFileItem(
      mr,
      mrVersion,
      { ...diffFile, old_path: 'folder/a.py', new_path: 'folder/a.py' },
      '/repo',
      () => DISCUSSION_STATE_NONE,
    );
    const [folder] = new ChangedFolderItem('', [{ path: 'folder/a.py', item: fileItem }]).getChildren();
    const clipboardSpy = jest.spyOn(vscode.env.clipboard, 'writeText');

    await openInGitLab(folder as ChangedFolderItem);

    expect(clipboardSpy).toHaveBeenCalledWith('folder');
  });
});
