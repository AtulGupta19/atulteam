import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Search, Hash, Send, MessageSquarePlus, X } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/common/Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  sendMessage,
  startOrGetDirectConversation,
  subscribeConversations,
  subscribeMessages,
} from '../services/messageService';
import { listStudents } from '../services/userService';
import { formatRelativeDate } from '../utils/assets';
import type { ChatMessage, Conversation, StudentProfile } from '../types';

export default function MessagesPage() {
  const { conversationId: paramConvId } = useParams<{ conversationId?: string }>();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>(paramConvId || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [peers, setPeers] = useState<StudentProfile[]>([]);
  const [peerSearch, setPeerSearch] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (paramConvId) setActiveConvId(paramConvId);
  }, [paramConvId]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeConversations(
      user.uid,
      (list) => {
        setConversations(list);
        if (!activeConvId && list.length > 0) {
          setActiveConvId(list[0].conversationId);
        }
      },
      () => undefined
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeMessages(
      activeConvId,
      (list) => setMessages(list),
      () => undefined
    );
    return () => unsub();
  }, [activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversationId === activeConvId) || null,
    [conversations, activeConvId]
  );

  const getConversationDisplay = (conv: Conversation) => {
    if (conv.conversationType === 'project') {
      return { name: conv.title, avatar: '', isGroup: true };
    }
    const other = (conv.participantMeta || []).find((p) => p.uid !== user?.uid);
    return {
      name: other?.name || conv.title,
      avatar: other?.avatar || '',
      isGroup: false,
    };
  };

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const disp = getConversationDisplay(c);
      return (
        disp.name.toLowerCase().includes(q) || (c.lastMessage || '').toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, convSearch, user?.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !profile || !draft.trim()) return;
    const text = draft;
    setDraft('');
    setSending(true);
    try {
      await sendMessage(activeConversation, profile, text);
    } catch (err) {
      setDraft(text);
      showToast(err instanceof Error ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const openNewChatPicker = async () => {
    setNewChatOpen(true);
    if (peers.length === 0) {
      const list = await listStudents(50).catch(() => []);
      setPeers(list.filter((s) => s.uid !== user?.uid));
    }
  };

  const handleStartDirectChat = async (peer: StudentProfile) => {
    if (!profile) return;
    try {
      const conv = await startOrGetDirectConversation(profile, peer);
      setNewChatOpen(false);
      setActiveConvId(conv.conversationId);
      navigate(`/messages/${conv.conversationId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start chat.', 'error');
    }
  };

  const filteredPeers = peers.filter((p) => {
    const q = peerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.college.toLowerCase().includes(q) ||
      (p.skills || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  return (
    <AppLayout
      showSearch={false}
      fullBleed
      headerLeft={<h1 className="font-title text-title-lg text-on-surface">Messages</h1>}
      headerRight={
        <button
          type="button"
          onClick={openNewChatPicker}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-md"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span className="hidden sm:inline">New Chat</span>
        </button>
      }
    >
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-4rem)]">
        {/* Left Conversation List */}
        <section className="lg:col-span-4 bg-surface border-b lg:border-b-0 lg:border-r border-border flex flex-col">
          <div className="p-gutter-md border-b border-border">
            <div className="relative">
              <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded border border-border bg-background pl-9 pr-3 py-2 text-body-sm focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-border overflow-y-auto flex-1">
            {filteredConversations.length === 0 ? (
              <div className="p-gutter-lg text-center text-body-sm text-text-secondary flex flex-col items-center gap-3">
                <p>No conversations yet.</p>
                <button
                  type="button"
                  onClick={openNewChatPicker}
                  className="px-3.5 py-1.5 rounded bg-primary text-on-primary text-label-md"
                >
                  Start a Direct Message
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const disp = getConversationDisplay(conv);
                const selected = conv.conversationId === activeConvId;
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.conversationId);
                      navigate(`/messages/${conv.conversationId}`);
                    }}
                    className={`w-full text-left p-gutter-md flex items-start gap-3 transition-colors ${
                      selected ? 'bg-primary-container' : 'hover:bg-surface-subtle'
                    }`}
                  >
                    {disp.isGroup ? (
                      <div className="w-10 h-10 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                        <Hash className="w-5 h-5" />
                      </div>
                    ) : (
                      <Avatar src={disp.avatar} name={disp.name} size="md" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-label-lg text-on-surface truncate">{disp.name}</span>
                          {conv.isDemo && (
                            <span className="px-1.5 py-0.5 rounded bg-accent-container/70 text-on-accent-container text-[10px] font-medium shrink-0">
                              Demo
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-label-sm shrink-0 ${
                            selected ? 'text-on-primary-container' : 'text-text-secondary'
                          }`}
                        >
                          {formatRelativeDate(conv.lastMessageAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-body-sm truncate ${
                            selected ? 'text-on-primary-container' : 'text-text-secondary'
                          }`}
                        >
                          {conv.lastMessage || 'No messages yet'}
                        </p>
                        {Boolean(conv.unreadCount && conv.unreadCount > 0 && !selected) && (
                          <span className="px-1.5 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-semibold tabular-nums shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Active Chat Panel */}
        <section className="lg:col-span-8 bg-background flex flex-col justify-between min-h-[60vh]">
          {activeConversation ? (
            <>
              {/* Chat Header */}
              <div className="bg-surface border-b border-border px-gutter-lg py-3.5 flex items-center justify-between gap-3">
                {(() => {
                  const disp = getConversationDisplay(activeConversation);
                  return (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        {disp.isGroup ? (
                          <div className="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                            <Hash className="w-4 h-4" />
                          </div>
                        ) : (
                          <Avatar src={disp.avatar} name={disp.name} size="sm" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-title text-title-md text-on-surface truncate">
                              {disp.name}
                            </h2>
                            {activeConversation.isDemo && (
                              <span className="px-2 py-0.5 rounded-full bg-accent-container text-on-accent-container text-label-sm shrink-0">
                                Demo Mode (Simulated)
                              </span>
                            )}
                          </div>
                          <p className="text-body-sm text-on-success-container flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-success inline-block" />
                            <span>
                              {activeConversation.participantIds.length}{' '}
                              {activeConversation.participantIds.length === 1
                                ? 'participant'
                                : 'participants'}
                              {activeConversation.isDemo
                                ? ' • Local simulated chat (real users sync live via Firestore)'
                                : ''}
                            </span>
                          </p>
                        </div>
                      </div>
                      {activeConversation.projectId && (
                        <Link
                          to={`/projects/${activeConversation.projectId}`}
                          className="px-3 py-1.5 rounded border border-border text-label-md text-on-surface hover:bg-surface-subtle shrink-0"
                        >
                          View Project
                        </Link>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Message History */}
              <div className="flex-1 p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto max-h-[calc(100vh-14rem)]">
                {messages.length === 0 ? (
                  <div className="my-auto text-center text-body-md text-text-secondary">
                    No messages yet. Say hello to start collaborating!
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === user?.uid;
                    return (
                      <div
                        key={msg.messageId}
                        className={`flex items-start gap-3 max-w-xl ${
                          isMine ? 'self-end flex-row-reverse' : ''
                        }`}
                      >
                        <Avatar src={msg.senderAvatar} name={msg.senderName} size="sm" />
                        <div
                          className={`rounded-md p-3 shadow-sm ${
                            isMine
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface border border-border text-on-surface'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <span className="text-label-md">{msg.senderName}</span>
                            <span
                              className={`text-label-sm ${
                                isMine ? 'opacity-80' : 'text-text-secondary'
                              }`}
                            >
                              {formatRelativeDate(msg.createdAt)}
                            </span>
                          </div>
                          <p className="text-body-md whitespace-pre-wrap break-words">{msg.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input */}
              <form
                onSubmit={handleSend}
                className="bg-surface border-t border-border p-gutter-md flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={2000}
                  placeholder={`Message ${getConversationDisplay(activeConversation).name}...`}
                  className="flex-1 rounded border border-border bg-background px-4 py-2.5 text-body-md focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 px-gutter-lg py-2.5 rounded bg-primary text-on-primary hover:bg-primary-hover text-label-lg disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-gutter-xl text-center gap-3">
              <p className="font-title text-title-lg text-on-surface">Select a conversation</p>
              <p className="text-body-md text-text-secondary max-w-sm">
                Choose a team channel or direct message from the sidebar, or start a new chat with a
                fellow student.
              </p>
              <button
                type="button"
                onClick={openNewChatPicker}
                className="px-gutter-lg py-2 rounded bg-primary text-on-primary text-label-lg hover:bg-primary-hover"
              >
                Start New Chat
              </button>
            </div>
          )}
        </section>
      </div>

      {/* New Chat Modal */}
      {newChatOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
        >
          <div className="bg-surface rounded-md border border-border shadow-lg max-w-md w-full p-gutter-lg flex flex-col gap-4 max-h-[80vh]">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h2 className="font-title text-title-lg text-on-surface">Start a Direct Message</h2>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                aria-label="Close"
                className="p-1 text-text-secondary hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="search"
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
              placeholder="Search students by name, college, or skill..."
              className="w-full rounded border border-border bg-background px-3 py-2 text-body-sm"
            />
            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {filteredPeers.length === 0 ? (
                <p className="py-6 text-center text-body-sm text-text-secondary">
                  No other students found yet.
                </p>
              ) : (
                filteredPeers.map((peer) => (
                  <button
                    key={peer.uid}
                    type="button"
                    onClick={() => handleStartDirectChat(peer)}
                    className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-surface-subtle text-left rounded"
                  >
                    <Avatar src={peer.photoURL} name={peer.fullName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-label-lg text-on-surface truncate">{peer.fullName}</p>
                        {peer.isDemo && (
                          <span className="px-1.5 py-0.5 rounded bg-accent-container/70 text-on-accent-container text-[10px] font-medium shrink-0">
                            Demo
                          </span>
                        )}
                      </div>
                      <p className="text-body-sm text-text-secondary truncate">
                        {peer.college || 'Student'} • {peer.preferredRole}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
