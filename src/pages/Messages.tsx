import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { d1Client } from '../lib/d1Client';
import { supabase } from '../lib/supabaseClient';
import { Conversation, Message, Profile } from '../types';
import { KonectaRealtimeService } from '../lib/realtime';
import { uploadMediaToCloudinary, cldVideo, cldVideoPoster, cldVideoOriginalFallback } from '../lib/cloudinary';
import { ModernAudioPlayer } from '../components/ModernAudioPlayer';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { useT } from '../context/LanguageContext';
import { useUI, useHideBottomNav } from '../context/UIContext';
import { GoogleDrivePickerModal, SelectedDocumentResult } from '../components/GoogleDrivePickerModal';
import {
  MessagesSquare,
  MessageSquare,
  Plus,
  ArrowLeft,
  Timer,
  FileText,
  X,
  Send,
  Paperclip,
  Mic,
  Search,
  ExternalLink,
  AlertCircle,
  CheckCheck,
  Check,
  Heart
} from 'lucide-react';

interface MessagesProps {
  user: any;
  onOpenAuth: () => void;
  onConversationOpenChange?: (open: boolean) => void;
  onUnreadCountChange?: (count: number) => void;
  onNavigateTab?: (tab: string) => void;
  initialTargetProfile?: Profile | null;
  onClearInitialTarget?: () => void;
}

export const Messages: React.FC<MessagesProps> = ({ 
  user, 
  onOpenAuth,
  onConversationOpenChange,
  onUnreadCountChange,
  onNavigateTab,
  initialTargetProfile,
  onClearInitialTarget
}) => {
  const { t } = useT();
  const { showToast } = useUI();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isBlurred, setIsBlurred] = useState(false);

  // Presence map for participants
  const [presenceMap, setPresenceMap] = useState<Record<string, { last_seen_at?: string; updated_at?: string }>>({});
  const [onlineFriends, setOnlineFriends] = useState<Profile[]>([]);
  const [isMyOnlineStatusVisible, setIsMyOnlineStatusVisible] = useState(true);

  // Media Attachment State
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<SelectedDocumentResult | null>(null);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Voice Note State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  // Disappearing Messages State
  const [disappearingHours, setDisappearingHours] = useState<number>(0);
  const [showDisappearingMenu, setShowDisappearingMenu] = useState(false);

  // New Conversation Modal State
  const [showNewConvModal, setShowNewConvModal] = useState(false);
  const [searchMember, setSearchMember] = useState('');
  const [membersList, setMembersList] = useState<Profile[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [startingConv, setStartingConv] = useState(false);

  useHideBottomNav('messages-new-conv', showNewConvModal);
  useHideBottomNav('messages-drive-modal', showDriveModal);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedConvRef = useRef<Conversation | null>(null);
  useEffect(() => {
    selectedConvRef.current = selectedConv;
  }, [selectedConv]);

  useEffect(() => {
    if (!user) return;

    fetchConversations();
    fetchOnlineFriends();

    const onlineInterval = setInterval(fetchOnlineFriends, 60000);
    const messagesSyncInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchConversations(true);
        if (selectedConvRef.current?.id) {
          fetchMessages(selectedConvRef.current.id, true);
        }
      }
    }, 15000);

    const unsubGlobalMessages = KonectaRealtimeService.subscribe('messages', () => {
      fetchConversations(true);
    });

    const unsubMembers = KonectaRealtimeService.subscribe('conversation_members', (payload: any) => {
      if (!payload?.new || payload.new.user_id === user.id) {
        fetchConversations(true);
      }
    });

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        fetchOnlineFriends();
        fetchConversations(true);
        if (selectedConvRef.current?.id) {
          fetchMessages(selectedConvRef.current.id, true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVis);

    const handleBlur = () => setIsBlurred(true);
    const handleFocus = () => {
      setIsBlurred(false);
      fetchConversations(true);
      if (selectedConvRef.current?.id) {
        fetchMessages(selectedConvRef.current.id, true);
      }
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(onlineInterval);
      clearInterval(messagesSyncInterval);
      unsubGlobalMessages();
      unsubMembers();
      document.removeEventListener('visibilitychange', handleVis);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user]);

  const fetchOnlineFriends = async () => {
    if (!user) return;
    try {
      const res = await d1Client.messages.getEligibleOnlineFriends(user.id);
      if (res.data) {
        setOnlineFriends(res.data.onlineFriends || []);
        setIsMyOnlineStatusVisible(res.data.isMyStatusVisible !== false);
      }
    } catch (e) {
      console.warn('Aviso ao carregar amigos online:', e);
    }
  };

  // Handle mobile conversation open change callback
  useEffect(() => {
    const isMobile = window.innerWidth < 1024;
    if (isMobile) {
      onConversationOpenChange?.(Boolean(selectedConv));
    }
  }, [selectedConv]);

  // Handle window resize to auto-select on desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024 && !selectedConv && conversations.length > 0 && !initialTargetProfile) {
        setSelectedConv(conversations[0]);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [conversations, selectedConv, initialTargetProfile]);

  // Open direct chat when routed from PublicProfile "Mensagem" button
  useEffect(() => {
    if (!user || !initialTargetProfile || loading) return;
    const run = async () => {
      await handleStartConversationWith(initialTargetProfile);
      onClearInitialTarget?.();
    };
    run();
  }, [user, initialTargetProfile, loading]);

  // Realtime subscription & mark read for active conversation
  useEffect(() => {
    if (!selectedConv) return;

    fetchMessages(selectedConv.id);
    markConversationAsRead(selectedConv.id);

    const unsubscribe = KonectaRealtimeService.subscribe('messages', (payload: any) => {
      if (payload.new && payload.new.conversation_id === selectedConv.id) {
        const incoming = payload.new;
        setMessages(prev => {
          if (prev.some(m => m.id === incoming.id)) return prev;
          const mapped: Message = {
            id: incoming.id,
            conversation_id: incoming.conversation_id,
            sender_id: incoming.sender_id,
            content: incoming.body || '',
            body: incoming.body || '',
            attachment_url: incoming.attachment_url,
            media_url: incoming.attachment_url,
            message_type: incoming.message_type,
            status: 'sent',
            created_at: incoming.created_at || new Date().toISOString(),
            expires_at: incoming.expires_at
          };
          return [...prev, mapped];
        });
        markConversationAsRead(selectedConv.id);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [selectedConv?.id]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const markConversationAsRead = async (convId: string) => {
    if (!user) return;
    try {
      await supabase
        .from('conversation_members')
        .update({ last_read_at: new Date().toISOString() })
        .match({ conversation_id: convId, user_id: user.id });

      setConversations(prev => {
        const next = prev.map(c => c.id === convId ? { ...c, unread_count: 0 } : c);
        const totalUnread = next.reduce((acc, c) => acc + (c.unread_count || 0), 0);
        onUnreadCountChange?.(totalUnread);
        return next;
      });
    } catch (e) {
      console.error('Erro ao marcar conversa como lida:', e);
    }
  };

  const fetchConversations = async (background = false) => {
    if (!background) setLoading(true);
    try {
      const d1Res = await d1Client.messages.listConversations();
      const list: Conversation[] = d1Res.data?.data || [];
      setConversations(list);

      // Total unread messages count across all conversations
      const totalUnread = list.reduce((acc, c) => acc + (c.unread_count || 0), 0);
      onUnreadCountChange?.(totalUnread);

      // Auto-select on desktop
      if (window.innerWidth >= 1024 && !selectedConvRef.current && list.length > 0) {
        setSelectedConv(list[0]);
      }

      // Collect user_ids for presence check
      const participantIds: string[] = [];
      list.forEach(c => {
        c.participants?.forEach(p => {
          if (p.id && p.id !== user.id) participantIds.push(p.id);
        });
      });

      if (participantIds.length > 0) {
        fetchPresenceForUsers(participantIds);
      }
    } catch (err: any) {
      if (!background) console.error('Erro ao carregar conversas:', err?.message || err);
    } finally {
      if (!background) setLoading(false);
    }
  };

  const fetchPresenceForUsers = async (userIds: string[]) => {
    try {
      const res = await d1Client.messages.getPresenceForUsers(userIds);
      if (res.data?.data) {
        setPresenceMap(prev => ({ ...prev, ...res.data.data }));
      }
    } catch (err) {
      console.error('Aviso ao ler presença de utilizadores:', err);
    }
  };

  const fetchMessages = async (convId: string, background = false) => {
    try {
      const d1Res = await d1Client.messages.getMessages(convId);
      let list: Message[] = d1Res.data?.data || [];

      if (disappearingHours > 0) {
        const cutoff = new Date(Date.now() - disappearingHours * 3600 * 1000);
        list = list.filter(m => new Date(m.created_at) > cutoff);
      }

      setMessages(list);
    } catch (err: any) {
      if (!background) console.error('Erro ao carregar mensagens:', err?.message || err);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!newMessage.trim() && !attachedFile) || !selectedConv || sending) return;

    const contentText = newMessage.trim();
    const currentFile = attachedFile;
    const currentDoc = attachedDoc;
    const previewUrl = attachedPreview;

    if (!contentText && !currentFile && !currentDoc) return;

    // Reset input fields immediately (optimistic UI)
    setNewMessage('');
    setAttachedFile(null);
    setAttachedDoc(null);
    setAttachedPreview(null);

    const tempId = `temp-${Date.now()}`;
    const defaultBody = currentDoc 
      ? `📄 Documento: ${currentDoc.name}`
      : currentFile 
        ? 'Mídia enviada' 
        : 'Mensagem';

    const optimisticMsg: Message = {
      id: tempId,
      conversation_id: selectedConv.id,
      sender_id: user.id,
      content: contentText || defaultBody,
      body: contentText || defaultBody,
      attachment_url: currentDoc ? (currentDoc.cloudinaryUrl || currentDoc.driveUrl) : previewUrl || undefined,
      media_url: currentDoc ? (currentDoc.cloudinaryUrl || currentDoc.driveUrl) : previewUrl || undefined,
      message_type: currentDoc ? 'document' : currentFile ? (currentFile.type.startsWith('video/') ? 'video' : 'image') : 'text',
      status: 'sending',
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, optimisticMsg]);
    setSending(true);

    try {
      let mediaUrl: string | undefined = undefined;

      if (currentDoc) {
        mediaUrl = currentDoc.cloudinaryUrl || currentDoc.driveUrl;
      } else if (currentFile) {
        const uploadRes = await uploadMediaToCloudinary(currentFile, undefined, { kind: 'chat', userId: user?.id });
        mediaUrl = uploadRes.secure_url;
      }

      const bodyText = contentText || defaultBody;
      const res = await d1Client.messages.sendMessage(
        selectedConv.id, 
        bodyText, 
        mediaUrl, 
        disappearingHours || undefined,
        currentDoc ? 'document' : undefined
      );
      
      if (res.error || !res.data?.data) {
        throw new Error(res.error?.message || 'Não foi possível enviar a mensagem.');
      }

      const confirmedMsg: Message = {
        ...res.data.data,
        status: 'sent'
      };

      setMessages(prev => prev.map(m => m.id === tempId ? confirmedMsg : m));
      fetchConversations();
    } catch (err: any) {
      console.error('Erro ao enviar mensagem:', err?.message || err);
      // Mark as failed instead of alert
      setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'failed' } : m));
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (msg: Message) => {
    if (!selectedConv) return;
    setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'sending' } : m));
    try {
      const res = await d1Client.messages.sendMessage(selectedConv.id, msg.body || msg.content, msg.attachment_url, disappearingHours || undefined);
      if (res.error || !res.data?.data) throw new Error(res.error?.message || 'Falha ao reenviar');
      const confirmed: Message = { ...res.data.data, status: 'sent' };
      setMessages(prev => prev.map(m => m.id === msg.id ? confirmed : m));
      fetchConversations();
    } catch (err) {
      console.error('Erro ao tentar reenviar:', err);
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, status: 'failed' } : m));
    }
  };

  // Voice Note Handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Não foi possível aceder ao microfone:', err);
    }
  };

  const stopAndSendRecording = async () => {
    if (!mediaRecorderRef.current || !selectedConv) return;

    clearInterval(recordingTimerRef.current);
    const recorder = mediaRecorderRef.current;

    recorder.onstop = async () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const audioFile = new File([audioBlob], `nota_voz_${Date.now()}.webm`, { type: 'audio/webm' });
      recorder.stream.getTracks().forEach(track => track.stop());

      setIsRecording(false);

      const tempId = `temp-${Date.now()}`;
      const tempAudioUrl = URL.createObjectURL(audioBlob);
      const optimisticMsg: Message = {
        id: tempId,
        conversation_id: selectedConv.id,
        sender_id: user.id,
        content: 'Nota de voz',
        body: 'Nota de voz',
        attachment_url: tempAudioUrl,
        media_url: tempAudioUrl,
        message_type: 'audio',
        status: 'sending',
        created_at: new Date().toISOString()
      };

      setMessages(prev => [...prev, optimisticMsg]);
      setSending(true);

      try {
        const uploadRes = await uploadMediaToCloudinary(audioFile, undefined, { kind: 'chat', userId: user?.id });
        const res = await d1Client.messages.sendMessage(selectedConv.id, t('messages.voice_note'), uploadRes.secure_url, disappearingHours || undefined);
        if (res.data?.data) {
          const confirmed = { ...res.data.data, status: 'sent' as const };
          setMessages(prev => prev.map(m => m.id === tempId ? confirmed : m));
        }
        fetchConversations();
      } catch (err: any) {
        console.error('Erro ao enviar nota de voz:', err);
        setMessages(prev => prev.map(m => m.id === tempId ? { ...m, status: 'failed' } : m));
      } finally {
        setSending(false);
      }
    };

    recorder.stop();
  };

  const cancelRecording = () => {
    if (!mediaRecorderRef.current) return;
    clearInterval(recordingTimerRef.current);
    mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    mediaRecorderRef.current.stop();
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const handleSearchMembers = async (queryText: string) => {
    setSearchMember(queryText);
    if (queryText.trim().length < 1) {
      setMembersList([]);
      return;
    }

    setSearchingMembers(true);
    try {
      const d1Res = await d1Client.messages.searchProfiles(queryText.trim());
      setMembersList(d1Res.data?.data || d1Res.data || []);
    } catch (err: any) {
      console.error('Erro ao pesquisar membros:', err?.message || err);
      setMembersList([]);
    } finally {
      setSearchingMembers(false);
    }
  };

  const handleStartConversationWith = async (targetUser: Profile) => {
    setStartingConv(true);
    try {
      const existing = conversations.find(c =>
        c.participants?.some(p => p.id === targetUser.id)
      );

      if (existing) {
        setSelectedConv(existing);
        setShowNewConvModal(false);
        setStartingConv(false);
        return;
      }

      const res = await d1Client.messages.startConversation(targetUser.id);
      if (!res.data?.data) {
        throw new Error(res.error?.message || 'Falha ao iniciar conversa.');
      }

      const newConv = res.data.data;
      setShowNewConvModal(false);
      setSearchMember('');
      setMembersList([]);
      await fetchConversations();
      setSelectedConv({
        ...newConv,
        participants: [targetUser]
      });
    } catch (err: any) {
      console.error('Erro ao iniciar conversa:', err?.message || err);
      showToast(err?.message || 'Não foi possível criar a conversa.', 'error');
    } finally {
      setStartingConv(false);
    }
  };

  const handleBackToList = () => {
    setSelectedConv(null);
    onConversationOpenChange?.(false);
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-20 px-6 text-center">
        <div className="w-14 h-14 rounded-full bg-konecta-navy/5 flex items-center justify-center mx-auto mb-4 text-konecta-navy">
          <MessagesSquare size={28} />
        </div>
        <h2 className="text-xl font-bold mb-2 text-konecta-navy">{t('nav.messages')}</h2>
        <p className="text-gray-600 mb-6 text-sm leading-relaxed">
          {t('messages.select_hint')}
        </p>
        <button onClick={onOpenAuth} className="btn-primary w-full text-xs py-3 rounded-full">
          {t('common.enter')}
        </button>
      </div>
    );
  }

  const otherParticipant = selectedConv?.participants?.find(p => p.id !== user.id);
  const otherMemberObj = selectedConv?.conversation_members?.find((m: any) => m.user_id === otherParticipant?.id);
  const otherLastReadAt = otherMemberObj?.last_read_at;

  const presenceObj = otherParticipant?.id ? presenceMap[otherParticipant.id] : undefined;
  const presenceInfo = formatPresenceStatus(t, presenceObj);

  return (
    <div
      className={`w-full max-w-[1840px] mx-auto lg:px-6 lg:py-4 ${
        selectedConv
          ? 'h-[100dvh] lg:h-[calc(100vh-5.5rem)]'
          : 'h-[calc(100dvh-3.5rem-4.25rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:h-[calc(100dvh-4rem-4.25rem)] lg:h-[calc(100vh-5.5rem)]'
      }`}
    >
      
      <div className="flex w-full h-full min-h-0 bg-white lg:rounded-2xl lg:border lg:border-gray-200 overflow-hidden">
        
        {/* Sidebar: Conversation List (Hidden on mobile when conversation is selected) */}
        <div className={`w-full lg:w-72 xl:w-80 lg:shrink-0 min-h-0 border-r border-gray-200 flex flex-col bg-gray-50/50 ${
          selectedConv ? 'hidden lg:flex' : 'flex'
        }`}>
          <div className="px-3.5 py-2.5 border-b border-gray-200 flex items-center justify-between bg-white shrink-0">
            <h1 className="text-base sm:text-lg font-bold text-konecta-navy flex items-center gap-2">
              <MessageSquare size={18} className="text-konecta-navy" />
              {t('messages.title')}
            </h1>
            <button
              onClick={() => {
                setShowNewConvModal(true);
                setSearchMember('');
                setMembersList([]);
                setTimeout(() => searchInputRef.current?.focus(), 100);
              }}
              className="w-9 h-9 rounded-full bg-konecta-navy text-white flex items-center justify-center hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-konecta-navy transition-colors"
              aria-label={t('messages.new')}
              title={t('messages.new')}
            >
              <Plus size={18} />
            </button>
          </div>

          {/* Online Friends Section */}
          {!isMyOnlineStatusVisible ? (
            <div className="px-3 py-2 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between gap-2 shrink-0">
              <p className="text-[11px] text-amber-900 leading-tight">
                {t('messages.online_hint')}
              </p>
              {onNavigateTab && (
                <button
                  onClick={() => onNavigateTab('settings')}
                  className="text-[11px] font-bold text-konecta-navy underline shrink-0"
                >
                  {t('common.settings')}
                </button>
              )}
            </div>
          ) : onlineFriends.length > 0 ? (
            <div className="px-3 py-2 bg-white border-b border-gray-100 shrink-0">
              <span className="text-[10px] font-bold text-gray-500 px-1 mb-1.5 block">
                {t('messages.online_friends')} ({onlineFriends.length})
              </span>
              <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide">
                {onlineFriends.map(friend => (
                  <button
                    key={friend.id || friend.user_id}
                    onClick={() => handleStartConversationWith(friend)}
                    className="flex flex-col items-center shrink-0 w-12 group focus:outline-none"
                    title={`${t('messages.chat_start')} ${friend.full_name || friend.display_name}`}
                  >
                    <StoryRingAvatar
                      userId={friend.user_id || friend.id}
                      avatarUrl={friend.avatar_url}
                      name={friend.full_name || friend.display_name || 'U'}
                      sizeClass="w-11 h-11"
                      showOnlineDot={true}
                      openStoryOnClick={false}
                      className="group-hover:scale-105 transition-transform"
                    />
                    <span className="text-[10px] font-medium text-gray-700 truncate w-full text-center mt-1">
                      {(friend.full_name || friend.display_name || '').split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className={`flex-1 overflow-y-auto p-2 space-y-1 transition-all duration-500 ${isBlurred ? 'blur-xl grayscale pointer-events-none' : ''}`}>
            {loading ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-16 bg-gray-200 rounded-2xl animate-pulse"></div>
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-16 px-4 space-y-3">
                <MessagesSquare size={36} className="text-gray-300 mx-auto" />
                <p className="text-gray-600 text-sm font-normal">{t('messages.empty')}</p>
                <button
                  onClick={() => setShowNewConvModal(true)}
                  className="btn-primary py-2 px-4 text-xs rounded-full font-medium"
                >
                  {t('messages.search_member')}
                </button>
              </div>
            ) : (
              conversations.map((conv) => {
                const partner = conv.participants?.find(p => p.id !== user.id);
                const isSelected = selectedConv?.id === conv.id;
                const hasUnread = (conv.unread_count || 0) > 0;
                const nameStr = partner?.full_name || partner?.display_name || 'Membro Konecta';
                const initial = nameStr.charAt(0).toUpperCase() || 'K';
                const avatarBg = getAvatarBgColor(partner?.id || 'default');

                return (
                  <button
                    key={conv.id}
                    onClick={() => {
                      setSelectedConv(conv);
                      onConversationOpenChange?.(true);
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-all text-left focus-visible:ring-2 focus-visible:ring-konecta-navy ${
                      isSelected 
                        ? 'bg-konecta-navy text-white shadow-none' 
                        : 'hover:bg-white text-konecta-navy'
                    }`}
                  >
                    <StoryRingAvatar
                      userId={partner?.user_id || partner?.id}
                      avatarUrl={partner?.avatar_url}
                      name={nameStr}
                      sizeClass="w-11 h-11"
                      fallbackTextClass={`font-bold text-sm text-white ${avatarBg}`}
                      openStoryOnClick={true}
                    />
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className={`text-sm truncate ${
                          hasUnread && !isSelected ? 'font-extrabold text-konecta-navy' : isSelected ? 'font-bold text-white' : 'font-semibold text-gray-900'
                        }`}>
                          {nameStr}
                        </span>
                        <span className={`text-xs shrink-0 ${isSelected ? 'text-white/70' : 'text-gray-500'}`}>
                          {formatConvDate(t, conv.last_message_at)}
                        </span>
                      </div>
                      <p className={`text-xs truncate ${
                        hasUnread && !isSelected ? 'font-bold text-konecta-navy' : isSelected ? 'text-white/80' : 'text-gray-500'
                      }`}>
                        {cleanMessageSnippet(t, conv.last_message)}
                      </p>
                    </div>

                    {hasUnread && (
                      <span className="w-5 h-5 rounded-full bg-konecta-gold text-konecta-navy font-bold text-xs flex items-center justify-center shrink-0">
                        {conv.unread_count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Main Content: Message Feed & Chat Window */}
        <div className={`flex-1 min-h-0 min-w-0 flex-col bg-white ${
          selectedConv ? 'flex' : 'hidden lg:flex'
        }`}>
          {selectedConv ? (
            <>
              {/* Chat Header */}
              <div className="pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 px-2.5 sm:px-4 sm:py-2.5 border-b border-gray-200 flex items-center justify-between bg-white z-10 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Mobile Back Button */}
                  <button
                    onClick={handleBackToList}
                    className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center text-konecta-navy hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-konecta-navy shrink-0"
                    aria-label={t('messages.back')}
                    title={t('messages.back')}
                  >
                    <ArrowLeft size={20} />
                  </button>

                  <StoryRingAvatar
                    userId={otherParticipant?.user_id || otherParticipant?.id}
                    avatarUrl={otherParticipant?.avatar_url}
                    name={otherParticipant?.full_name || 'K'}
                    sizeClass="w-9 h-9"
                    fallbackTextClass="font-bold text-xs text-white bg-konecta-navy"
                    openStoryOnClick={true}
                  />
                  
                  <div className="truncate">
                    <h2 className="font-bold text-sm text-konecta-navy truncate leading-tight">
                      {otherParticipant?.full_name || 'Membro Konecta'}
                    </h2>
                    <p className="text-[11px] text-gray-500 flex items-center gap-1.5 font-medium truncate">
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        presenceInfo.isOnline ? 'bg-green-500' : 'bg-gray-300'
                      }`} />
                      {presenceInfo.text}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Disappearing Messages Toggle */}
                  <div className="relative">
                    <button
                      onClick={() => setShowDisappearingMenu(!showDisappearingMenu)}
                      className={`w-9 h-9 lg:w-auto lg:px-2.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-konecta-navy ${
                        disappearingHours > 0 
                          ? 'bg-amber-50 text-konecta-gold border border-amber-200 font-bold' 
                          : 'text-gray-500 hover:bg-gray-100'
                      }`}
                      aria-label={t('messages.disappearing')}
                      title={t('messages.disappearing')}
                    >
                      <Timer size={18} className={disappearingHours > 0 ? 'text-konecta-gold' : 'text-gray-500'} />
                      <span className="hidden lg:inline">
                        {disappearingHours === 0 ? t('messages.disappearing_normal') : `${disappearingHours === 24 ? '24 h' : disappearingHours === 168 ? t('messages.disappearing_7d') : t('messages.disappearing_30d')}`}
                      </span>
                    </button>

                    <AnimatePresence>
                      {showDisappearingMenu && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-gray-200 p-2 z-30 space-y-1 text-xs"
                        >
                          <p className="text-xs font-bold text-gray-500 px-3 py-1">{t('messages.disappearing')}</p>
                          {[
                            { label: t('messages.disappearing_off'), value: 0 },
                            { label: t('messages.disappearing_24h'), value: 24 },
                            { label: t('messages.disappearing_7d'), value: 168 },
                            { label: t('messages.disappearing_30d'), value: 720 },
                          ].map(opt => (
                            <button
                              key={opt.value}
                              onClick={() => {
                                setDisappearingHours(opt.value);
                                setShowDisappearingMenu(false);
                                if (selectedConv) fetchMessages(selectedConv.id);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl transition-colors text-xs font-medium ${
                                disappearingHours === opt.value ? 'bg-konecta-navy text-white font-bold' : 'hover:bg-gray-100 text-gray-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Message Feed List */}
              <div 
                className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 sm:p-4 space-y-2.5 bg-gray-50/50"
                role="log"
                aria-live="polite"
              >
                {messages.length === 0 ? (
                  <div className="text-center py-16 text-gray-500 text-xs space-y-2">
                    <p>{t('messages.empty_conv')}</p>
                  </div>
                ) : (
                  renderGroupedMessages(t, messages, user.id, otherLastReadAt, handleRetryMessage)
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Media & Document Preview Banner */}
              {(attachedPreview || attachedDoc) && (
                <div className="px-4 py-2.5 bg-gray-100 border-t border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {attachedDoc ? (
                      <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0 shadow-xs">
                        <FileText size={20} className="text-konecta-navy" />
                      </div>
                    ) : attachedFile?.type.startsWith('video/') ? (
                      <video src={attachedPreview!} className="w-12 h-12 object-cover rounded-xl" />
                    ) : (
                      <img src={attachedPreview!} alt="" className="w-12 h-12 object-cover rounded-xl" />
                    )}
                    <div className="truncate">
                      <p className="text-xs font-bold text-konecta-navy truncate max-w-[200px] sm:max-w-xs">
                        {attachedDoc ? attachedDoc.name : attachedFile?.name}
                      </p>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                        {attachedDoc ? (
                          <>
                            <span className="inline-block px-1.5 py-0.5 rounded-sm bg-blue-100 text-blue-700 font-semibold text-[10px]">Google Drive</span>
                            <span>{attachedDoc.sizeFormatted || 'Documento'}</span>
                          </>
                        ) : (
                          <span>{attachedFile ? (attachedFile.size / (1024 * 1024)).toFixed(1) + ' MB' : ''}</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setAttachedFile(null);
                      if (attachedPreview) URL.revokeObjectURL(attachedPreview);
                      setAttachedPreview(null);
                      setAttachedDoc(null);
                    }}
                    className="w-11 h-11 rounded-full text-gray-500 hover:text-red-600 flex items-center justify-center focus-visible:ring-2 focus-visible:ring-konecta-navy"
                    aria-label={t('messages.remove_attachment')}
                  >
                    <X size={20} />
                  </button>
                </div>
              )}

              {/* Message Input Bar */}
              <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 border-t border-gray-200 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0">
                {isRecording ? (
                  <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-2xl px-3.5 py-1.5 text-red-700">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
                      <span className="text-xs font-medium">{t('messages.recording')} {recordingSeconds}s</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={cancelRecording}
                        className="text-xs text-gray-600 hover:text-red-600 font-medium px-2 py-1 rounded-md"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        onClick={stopAndSendRecording}
                        className="w-9 h-9 rounded-full bg-konecta-navy text-white hover:bg-slate-800 flex items-center justify-center focus-visible:ring-2 focus-visible:ring-konecta-navy"
                        aria-label={t('messages.send')}
                        title={t('messages.send')}
                      >
                        <Send size={17} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
                    {/* Media Attach Button */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center shrink-0 focus-visible:ring-2 focus-visible:ring-konecta-navy"
                      title={t('messages.attach_media')}
                      aria-label={t('messages.attach_media')}
                    >
                      <Paperclip size={18} />
                    </button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="hidden"
                      accept="image/*,video/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setAttachedDoc(null);
                          setAttachedFile(file);
                          setAttachedPreview(URL.createObjectURL(file));
                        }
                      }}
                    />

                    {/* Google Drive Document Attach Button */}
                    <button
                      type="button"
                      onClick={() => setShowDriveModal(true)}
                      className="w-9 h-9 rounded-full bg-gray-100 hover:bg-blue-50 text-gray-700 hover:text-blue-600 flex items-center justify-center shrink-0 focus-visible:ring-2 focus-visible:ring-konecta-navy transition-colors"
                      title="Enviar documento do Google Drive"
                      aria-label="Google Drive Documento"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                        <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/>
                        <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44c-.8 1.4-1.2 2.95-1.2 4.5h27.5z" fill="#00ac47"/>
                        <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/>
                        <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/>
                        <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/>
                        <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/>
                      </svg>
                    </button>

                    {/* Microphone Voice Note Button */}
                    <button
                      type="button"
                      onClick={startRecording}
                      className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center shrink-0 focus-visible:ring-2 focus-visible:ring-konecta-navy"
                      title={t('messages.voice_note')}
                      aria-label={t('messages.voice_note')}
                    >
                      <Mic size={18} />
                    </button>

                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={t('messages.input_placeholder')}
                      aria-label={t('messages.input_placeholder')}
                      enterKeyHint="send"
                      className="flex-1 min-w-0 bg-gray-100 border-none focus:ring-2 focus:ring-konecta-navy rounded-full px-3.5 py-2 text-[14px] sm:text-sm text-konecta-navy outline-none"
                    />

                    {/* Send Button */}
                    <button
                      type="submit"
                      disabled={(!newMessage.trim() && !attachedFile && !attachedDoc) || sending}
                      className="w-9 h-9 rounded-full bg-konecta-navy text-white hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center shrink-0 focus-visible:ring-2 focus-visible:ring-konecta-navy"
                      title={t('messages.send')}
                      aria-label={t('messages.send')}
                    >
                      <Send size={17} />
                    </button>
                  </form>
                )}
              </div>

              {/* Google Drive Document Picker Modal */}
              <GoogleDrivePickerModal
                isOpen={showDriveModal}
                onClose={() => setShowDriveModal(false)}
                title="Enviar Documento do Google Drive"
                onSelectDocument={(doc) => {
                  setAttachedFile(null);
                  if (attachedPreview) URL.revokeObjectURL(attachedPreview);
                  setAttachedPreview(null);
                  setAttachedDoc(doc);
                }}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gray-50/30">
              <MessageSquare size={44} className="text-gray-300 mb-3" />
              <p className="text-gray-600 text-sm font-medium">{t('messages.select_hint')}</p>
              <button 
                onClick={() => setShowNewConvModal(true)}
                className="mt-4 btn-primary py-2.5 px-6 text-xs rounded-full font-medium"
              >
                {t('messages.search_member')}
              </button>
            </div>
          )}
        </div>

      </div>

      {/* New Conversation Modal / Bottom Sheet */}
      <AnimatePresence>
        {showNewConvModal && (
          <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-konecta-navy/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-white rounded-t-2xl md:rounded-2xl p-6 max-w-md w-full shadow-xl space-y-4 max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-base font-bold text-konecta-navy">{t('messages.search_member')}</h3>
                <button
                  onClick={() => setShowNewConvModal(false)}
                  className="w-11 h-11 rounded-full text-gray-400 hover:text-konecta-navy flex items-center justify-center focus-visible:ring-2 focus-visible:ring-konecta-navy"
                  aria-label="Fechar"
                >
                  <X size={20} />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-konecta-navy mb-1.5">
                  {t('messages.search_placeholder')}
                </label>
                <div className="relative">
                  <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    autoFocus
                    value={searchMember}
                    onChange={(e) => handleSearchMembers(e.target.value)}
                    placeholder={t('messages.search_hint')}
                    className="w-full bg-gray-100 border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-base text-konecta-navy outline-none focus:ring-2 focus:ring-konecta-navy"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 min-h-[160px]">
                {searchingMembers ? (
                  <div className="py-8 flex justify-center">
                    <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-konecta-navy"></div>
                  </div>
                ) : membersList.length === 0 ? (
                  searchMember.trim().length >= 2 ? (
                    <p className="text-xs text-gray-500 text-center py-8">{t('messages.search_empty')}</p>
                  ) : (
                    <p className="text-xs text-gray-500 text-center py-8">{t('messages.search_start')}</p>
                  )
                ) : (
                  membersList.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleStartConversationWith(m)}
                      disabled={startingConv}
                      className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-gray-100 transition-colors text-left focus-visible:ring-2 focus-visible:ring-konecta-navy"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-sm text-gray-600">
                          {m.avatar_url ? (
                            <img src={m.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <span>{(m.full_name || m.display_name || 'M').charAt(0).toUpperCase()}</span>
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-sm text-konecta-navy">{m.full_name || m.display_name || 'Utilizador'}</p>
                          <p className="text-xs text-gray-500">@{m.username || 'membro'}</p>
                        </div>
                      </div>
                      <span className="text-xs text-konecta-navy font-bold">{t('messages.chat_start')}</span>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

// Helper: Presence status formatting
function formatPresenceStatus(t: any, presenceRecord?: { last_seen_at?: string; updated_at?: string }): { isOnline: boolean; text: string } {
  if (!presenceRecord) return { isOnline: false, text: t('messages.offline') };
  const rawDate = presenceRecord.last_seen_at || presenceRecord.updated_at;
  if (!rawDate) return { isOnline: false, text: t('messages.offline') };

  const lastSeen = new Date(rawDate);
  const now = new Date();
  const diffMs = now.getTime() - lastSeen.getTime();

  if (diffMs < 300000) { // 5 minutes
    return { isOnline: true, text: t('messages.online_now') };
  }

  const isToday = lastSeen.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = lastSeen.toDateString() === yesterday.toDateString();

  const timeStr = lastSeen.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' });

  if (isToday) {
    return { isOnline: false, text: `${t('messages.last_seen_today')} ${timeStr}` };
  }
  if (isYesterday) {
    return { isOnline: false, text: t('messages.last_seen_yesterday') };
  }

  const day = String(lastSeen.getDate()).padStart(2, '0');
  const month = String(lastSeen.getMonth() + 1).padStart(2, '0');
  return { isOnline: false, text: `${t('messages.last_seen_at')} ${day}/${month}` };
}

// Helper: Conversation List date formatting
function formatConvDate(t: any, dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return t('messages.last_seen_yesterday').split(' ').pop() || 'Ontem';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

// Helper: Clean message snippet text
function cleanMessageSnippet(t: any, text?: string): string {
  if (!text) return '...';
  if (text.toLowerCase().includes('nota de voz')) return '🎤 ' + t('messages.voice_note');
  if (text === 'Midia enviada' || text === 'Mídia enviada') return '📷 ' + t('messages.media_sent');
  return text;
}

// Helper: Deterministic bg color for avatars
function getAvatarBgColor(id: string): string {
  const colors = ['bg-slate-700', 'bg-blue-800', 'bg-indigo-800', 'bg-sky-800', 'bg-slate-800'];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

// Helper: Render grouped messages by day and sender
function renderGroupedMessages(
  t: any,
  messages: Message[], 
  currentUserId: string, 
  otherLastReadAt?: string,
  onRetry?: (m: Message) => void
) {
  const groups: { dayLabel: string; msgs: Message[] }[] = [];

  messages.forEach(m => {
    const mDate = new Date(m.created_at);
    const now = new Date();
    let dayLabel = mDate.toLocaleDateString('pt-AO', { day: 'numeric', month: 'long' });

    if (mDate.toDateString() === now.toDateString()) {
      dayLabel = t('messages.today');
    } else {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      if (mDate.toDateString() === yesterday.toDateString()) {
        dayLabel = t('messages.yesterday');
      }
    }

    let lastGroup = groups[groups.length - 1];
    if (!lastGroup || lastGroup.dayLabel !== dayLabel) {
      lastGroup = { dayLabel, msgs: [] };
      groups.push(lastGroup);
    }
    lastGroup.msgs.push(m);
  });

  return groups.map((group, groupIdx) => (
    <div key={groupIdx} className="space-y-1.5">
      {/* Day Divider */}
      <div className="flex items-center justify-center my-2">
        <span className="text-[11px] font-semibold text-gray-500 bg-white border border-gray-200 px-2.5 py-0.5 rounded-full">
          {group.dayLabel}
        </span>
      </div>

      {group.msgs.map((m, idx) => {
        const isMe = m.sender_id === currentUserId;
        const nextMsg = group.msgs[idx + 1];
        const isLastInGroup = !nextMsg || nextMsg.sender_id !== m.sender_id || (new Date(nextMsg.created_at).getTime() - new Date(m.created_at).getTime() > 300000);

        // Honest read receipt
        const isReadByOther = isMe && otherLastReadAt && new Date(otherLastReadAt) >= new Date(m.created_at);

        // Voice note detection
        const isVoiceNote = (m.content || m.body || '').toLowerCase().includes('nota de voz');
        const mediaUrl = (m as any).media_url || m.attachment_url;
        const isDocument = (m as any).message_type === 'document' || 
          Boolean(mediaUrl && (
            mediaUrl.match(/\.(pdf|docx?|xlsx?|pptx?|txt|csv|odt|epub)(\?.*)?$/i) ||
            mediaUrl.includes('drive.google.com') ||
            mediaUrl.includes('konecta/documents')
          ));
        const isSending = m.status === 'sending';
        const isFailed = m.status === 'failed';

        return (
          <div 
            key={m.id}
            className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
          >
            <div className={`max-w-[78%] sm:max-w-[68%] px-3 py-2 rounded-2xl text-[13px] sm:text-sm leading-snug transition-all ${
              isFailed
                ? 'bg-red-50 border border-red-300 text-red-900 rounded-br-xs'
                : isMe 
                  ? `${isSending ? 'bg-konecta-navy/70' : 'bg-konecta-navy'} text-white rounded-br-xs` 
                  : 'bg-white border border-gray-200 text-gray-900 rounded-bl-xs'
            }`}>
              {/* Media & Document Render */}
              {mediaUrl && (
                <div className="mb-2 rounded-xl overflow-hidden">
                  {isVoiceNote || mediaUrl.match(/\.(mp3|wav|ogg|m4a|webm)$/i) ? (
                    <div className="p-1 bg-black/10 rounded-xl">
                      <ModernAudioPlayer src={mediaUrl} variant={isMe ? 'dark' : 'light'} />
                    </div>
                  ) : isDocument ? (
                    <a
                      href={mediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                        isMe
                          ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                          : 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-konecta-navy'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                        <FileText size={20} className="text-blue-500" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">
                          {m.body && m.body.startsWith('📄 Documento: ')
                            ? m.body.replace('📄 Documento: ', '')
                            : m.body || m.content || 'Documento Google Drive'}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] opacity-80 mt-0.5">
                          <span className="font-semibold uppercase tracking-wider text-[9px] bg-blue-500/20 px-1 rounded">Google Drive</span>
                          <span>•</span>
                          <span className="flex items-center gap-0.5 underline">
                            Abrir Documento
                            <ExternalLink size={11} />
                          </span>
                        </div>
                      </div>
                    </a>
                  ) : (mediaUrl.match(/\.(mp4|mov|webm|mkv|m4v|3gp)(\?|$)/i) || mediaUrl.includes('/video/upload/')) ? (
                    <video
                      src={cldVideo(mediaUrl, 720) || mediaUrl}
                      poster={cldVideoPoster(mediaUrl) || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      disablePictureInPicture
                      {...({ 'webkit-playsinline': 'true' } as any)}
                      onError={(e) => {
                        const v = e.currentTarget;
                        const fallbackUrl = cldVideoOriginalFallback(mediaUrl);
                        if (fallbackUrl && v.src !== fallbackUrl) {
                          v.src = fallbackUrl;
                          v.load();
                        }
                      }}
                      className="w-full max-h-48 sm:max-h-56 object-cover rounded-xl bg-black/10"
                    />
                  ) : (
                    <img src={mediaUrl} alt="" className="w-full max-h-48 sm:max-h-56 object-cover rounded-xl bg-black/10" />
                  )}
                </div>
              )}

              {/* Message Content */}
              {isVoiceNote ? (
                <div className="flex items-center gap-2 font-medium">
                  <Mic size={16} />
                  <span>{t('messages.voice_note')}</span>
                </div>
              ) : isDocument && (m.body?.startsWith('📄 Documento: ') || m.content?.startsWith('📄 Documento: ')) ? null : (
                <div className="whitespace-pre-wrap break-words space-y-1.5">
                  {renderMessageTextWithInAppLinks(
                    m.content === 'Midia enviada' || m.content === 'Mídia enviada' ? t('messages.media_sent') : (m.body || m.content),
                    isMe
                  )}
                </div>
              )}
            </div>

            {/* Error Retry Notice */}
            {isFailed && (
              <button
                onClick={() => onRetry?.(m)}
                className="flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700 mt-1 px-1 transition-colors"
              >
                <AlertCircle size={13} />
                <span>{t('messages.error_send')}</span>
              </button>
            )}

            {/* Time & Read Receipts Metadata (Shown on last message of group or when sending) */}
            {(isLastInGroup || isSending) && !isFailed && (
              <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-0.5 px-1">
                {isSending ? (
                  <span className="text-[10px] text-gray-400 flex items-center gap-1">
                    {t('messages.sending')}
                  </span>
                ) : (
                  <>
                    <span>{new Date(m.created_at).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}</span>
                    {isMe && (
                      isReadByOther ? (
                        <CheckCheck size={13} className="text-blue-500" aria-label={t('messages.read')} />
                      ) : (
                        <Check size={13} className="text-gray-400" aria-label={t('messages.delivered')} />
                      )
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  ));
}

function renderMessageTextWithInAppLinks(text: string | undefined, isMe: boolean) {
  if (!text) return null;
  const isStoryLikeMsg = text.includes('Curtiu o teu story');
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return (
    <>
      {isStoryLikeMsg && (
        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold mb-1 ${
          isMe ? 'bg-white/15 text-white' : 'bg-red-50 text-[#E41E3F]'
        }`}>
          <Heart size={12} fill="currentColor" />
          <span>Curtida de Story</span>
        </div>
      )}
      <div>
        {parts.map((part, i) => {
          if (!part.match(/^https?:\/\//)) {
            return <React.Fragment key={i}>{part}</React.Fragment>;
          }

          try {
            const parsed = new URL(part);
            const pathMatch = parsed.pathname.match(/^\/(p|r|i|c|u|l|s)\//);

            if (pathMatch) {
              const labels: Record<string, string> = {
                p: 'Abrir publicação',
                r: 'Ver Reel',
                i: 'Ver ideia',
                c: 'Abrir comunidade',
                u: 'Ver perfil',
                l: 'Abrir na Biblioteca',
                s: 'Ver Story'
              };
              const prefix = parsed.pathname.split('/')[1] || 'p';
              const label = labels[prefix] || 'Abrir na KONECTA';

              return (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    window.history.pushState({}, '', parsed.pathname);
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }}
                  className={`mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                    isMe
                      ? 'bg-white/15 hover:bg-white/25 text-konecta-gold'
                      : 'bg-[#E7F3FF] hover:bg-[#D8EAFF] text-[#1877F2]'
                  }`}
                >
                  <ExternalLink size={14} />
                  <span>{label}</span>
                </button>
              );
            }

            return (
              <a
                key={i}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline break-all ${isMe ? 'text-konecta-gold' : 'text-konecta-navy'}`}
              >
                {part}
              </a>
            );
          } catch {
            return <React.Fragment key={i}>{part}</React.Fragment>;
          }
        })}
      </div>
    </>
  );
}
