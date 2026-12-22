import { useMemo, useRef, useState } from 'react';
import { MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
  useToast,
} from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../hooks/useWorkspace';
import { usePermissions } from '../../hooks/usePermissions';
import { useWorkspaceMembersQuery } from '../workspaces/useWorkspaces';
import {
  useCreateCommentMutation,
  useDeleteCommentMutation,
  useTaskCommentsQuery,
  useUpdateCommentMutation,
} from './useComments';

const MAX_COMMENT_LENGTH = 3000;

function formatCommentTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Safely render comment text and highlight @mentions as React elements (no HTML injection).
 */
function renderSafeCommentBody(body, members) {
  if (!body) return null;
  const memberNames = members
    .map((m) => m.user?.name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (memberNames.length === 0) {
    return body;
  }

  const escaped = memberNames.map((n) =>
    n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const regex = new RegExp(`(@(?:${escaped.join('|')}))`, 'g');
  const parts = body.split(regex);

  return parts.map((part, idx) => {
    if (part.startsWith('@') && memberNames.includes(part.slice(1))) {
      return (
        <span
          key={idx}
          className="rounded bg-indigo-500/15 px-1 py-0.5 font-medium text-indigo-500"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function CommentThread({ taskId }) {
  const toast = useToast();
  const { user } = useAuth();
  const { activeWorkspaceId } = useWorkspace();
  const { isOwner, isAdmin, isViewer } = usePermissions();

  const [body, setBody] = useState('');
  const [selectedMentions, setSelectedMentions] = useState([]);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [submitError, setSubmitError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editBody, setEditBody] = useState('');
  const [commentToDelete, setCommentToDelete] = useState(null);
  const textareaRef = useRef(null);

  const commentsQuery = useTaskCommentsQuery(activeWorkspaceId, taskId);
  const membersQuery = useWorkspaceMembersQuery(activeWorkspaceId, {
    limit: 100,
  });
  const members = useMemo(
    () => membersQuery.data?.members || [],
    [membersQuery.data]
  );

  const createMutation = useCreateCommentMutation(activeWorkspaceId, taskId);
  const updateMutation = useUpdateCommentMutation(activeWorkspaceId, taskId);
  const deleteMutation = useDeleteCommentMutation(activeWorkspaceId, taskId);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return members.filter(
      (m) =>
        m.user?.name?.toLowerCase().includes(q) ||
        m.user?.email?.toLowerCase().includes(q)
    );
  }, [members, mentionQuery]);

  const handleBodyChange = (e) => {
    const val = e.target.value;
    setBody(val);
    setSubmitError('');

    const cursor = e.target.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursor);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(beforeCursor);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (member) => {
    if (!member?.user?._id) return;
    const cursor = textareaRef.current?.selectionStart ?? body.length;
    const beforeCursor = body.slice(0, cursor);
    const afterCursor = body.slice(cursor);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(beforeCursor);

    const mentionText = `@${member.user.name} `;
    let nextBody;
    if (match) {
      const start = match.index + (match[0].startsWith(' ') ? 1 : 0);
      nextBody = `${beforeCursor.slice(0, start)}${mentionText}${afterCursor}`;
    } else {
      nextBody = `${body}${mentionText}`;
    }

    setBody(nextBody);
    setMentionQuery(null);
    setSelectedMentions((prev) => {
      if (prev.some((m) => m.id === member.user._id)) return prev;
      return [...prev, { id: member.user._id, name: member.user.name }];
    });
    textareaRef.current?.focus();
  };

  const handleEditorKeyDown = (e) => {
    if (mentionQuery === null || mentionCandidates.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionIndex((i) => (i + 1) % mentionCandidates.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionIndex(
        (i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length
      );
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      insertMention(mentionCandidates[mentionIndex]);
    } else if (e.key === 'Escape') {
      setMentionQuery(null);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (createMutation.isPending) return;

    const trimmed = body.trim();
    if (!trimmed) {
      setSubmitError('Comment cannot be empty');
      return;
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setSubmitError(`Comment must not exceed ${MAX_COMMENT_LENGTH} characters`);
      return;
    }

    const activeMentionIds = [
      ...new Set(
        selectedMentions
          .filter((m) => trimmed.includes(`@${m.name}`))
          .map((m) => m.id)
      ),
    ];

    try {
      await createMutation.mutateAsync({
        body: trimmed,
        ...(activeMentionIds.length > 0 ? { mentions: activeMentionIds } : {}),
      });
      setBody('');
      setSelectedMentions([]);
      setMentionQuery(null);
      setSubmitError('');
    } catch (err) {
      setSubmitError(err?.message || 'Failed to post comment');
    }
  };

  const handleSaveEdit = async (commentId) => {
    const trimmed = editBody.trim();
    if (!trimmed || trimmed.length > MAX_COMMENT_LENGTH) return;
    try {
      await updateMutation.mutateAsync({ commentId, body: trimmed });
      setEditingId(null);
      setEditBody('');
      toast.success('Comment updated');
    } catch (err) {
      toast.error(err?.message || 'Failed to update comment');
    }
  };

  const handleConfirmDelete = async () => {
    if (!commentToDelete) return;
    try {
      await deleteMutation.mutateAsync(commentToDelete._id);
      setCommentToDelete(null);
      toast.success('Comment deleted');
    } catch (err) {
      toast.error(err?.message || 'Failed to delete comment');
    }
  };

  const comments = commentsQuery.data?.comments || [];

  return (
    <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5 text-left">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Comments ({comments.length})
        </h3>
      </div>

      {/* Comment list */}
      {commentsQuery.isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : commentsQuery.isError ? (
        <ErrorState
          title="Unable to load comments"
          message={commentsQuery.error?.message || 'Failed to fetch comments.'}
          onRetry={commentsQuery.refetch}
        />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Start the discussion or @mention a workspace teammate."
          className="py-6"
        />
      ) : (
        <div className="space-y-3">
          {comments.map((comment) => {
            const isAuthor = comment.authorId?._id === user?._id;
            const canModerate = isOwner || isAdmin || isAuthor;
            const isEditing = editingId === comment._id;

            return (
              <div
                key={comment._id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={comment.authorId?.name} size="xs" />
                    <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {comment.authorId?.name || 'Unknown'}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {formatCommentTime(comment.createdAt)}
                    </span>
                    {comment.isEdited && (
                      <Badge variant="neutral">edited</Badge>
                    )}
                  </div>

                  {canModerate && !isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="Edit comment"
                        onClick={() => {
                          setEditingId(comment._id);
                          setEditBody(comment.body);
                        }}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete comment"
                        onClick={() => setCommentToDelete(comment)}
                        className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={2}
                      maxLength={MAX_COMMENT_LENGTH}
                      aria-label="Edit comment body"
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingId(null)}
                        disabled={updateMutation.isPending}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        loading={updateMutation.isPending}
                        disabled={!editBody.trim() || updateMutation.isPending}
                        onClick={() => handleSaveEdit(comment._id)}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                    {renderSafeCommentBody(comment.body, members)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* New Comment Form */}
      {isViewer ? (
        <p className="text-xs text-[var(--text-muted)]">
          Viewers have read-only access and cannot post comments.
        </p>
      ) : (
        <form onSubmit={handleCreate} className="relative space-y-2">
          <div className="relative">
            <textarea
              ref={textareaRef}
              rows={3}
              maxLength={MAX_COMMENT_LENGTH}
              value={body}
              onChange={handleBodyChange}
              onKeyDown={handleEditorKeyDown}
              placeholder="Write a comment... Use @ to mention a workspace member"
              aria-label="Add a comment"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
            />

            {/* @Mention Autocomplete Popover */}
            {mentionQuery !== null && mentionCandidates.length > 0 && (
              <div
                role="listbox"
                aria-label="Mention workspace member"
                className="absolute bottom-full left-0 z-30 mb-1 max-h-44 w-64 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 shadow-lg"
              >
                {mentionCandidates.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={idx === mentionIndex}
                    onClick={() => insertMention(m)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                      idx === mentionIndex
                        ? 'bg-[var(--accent-soft)] text-indigo-500'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Avatar name={m.user?.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{m.user?.name}</p>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">
                        {m.user?.email}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {submitError && (
            <p className="text-xs text-rose-500" role="alert">
              {submitError}
            </p>
          )}

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-muted)]">
              {body.length}/{MAX_COMMENT_LENGTH}
            </span>
            <Button
              type="submit"
              size="sm"
              loading={createMutation.isPending}
              disabled={!body.trim() || createMutation.isPending}
            >
              <Send className="h-3.5 w-3.5" />
              Post Comment
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(commentToDelete)}
        onClose={() => setCommentToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Comment"
        description="Are you sure you want to delete this comment? This action cannot be undone."
        confirmLabel="Delete Comment"
        loading={deleteMutation.isPending}
      />
    </section>
  );
}
