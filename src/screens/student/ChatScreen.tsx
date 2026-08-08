import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  ScrollView,
  Modal,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useChatKeyboard } from '../../hooks/useChatKeyboard';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Audio, AVPlaybackStatus } from 'expo-av';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  getChatById,
  getChatMessages,
  sendMessage,
  markMessagesAsRead,
  subscribeToMessages,
} from '../../services/chatService';
import { uploadImage } from '../../services/imageUploadService';
import { handleChatCall, showCallOptions } from '../../services/callService';
import { Chat, ChatMessage } from '../../types';
import { supabase } from '../../config/supabase';
import { colors, typography, spacing } from '../../theme';
import { sendInstantNotification } from '../../services/realtimeNotificationService';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export const ChatScreen = ({ route, navigation }: any) => {
  const { chatId } = route.params;
  const { theme, isDarkMode } = useTheme();
  const {
    behavior: kbBehavior,
    keyboardVerticalOffset: kbOffset,
    keyboardOffset,
    inputBottomPadding,
  } = useChatKeyboard();
  const { user } = useAuth();
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [canRateSeller, setCanRateSeller] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const flatListRef = useRef<any>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentlyPlayingSoundRef = useRef<Audio.Sound | null>(null);
  const currentlyPlayingUriRef = useRef<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    if (isRecording && !isPaused) {
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    }
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [isRecording, isPaused]);

  useEffect(() => {
    fetchChatData();
    fetchMessages();

    // Subscribe to real-time messages
    const subscription = subscribeToMessages(chatId, (newMessage) => {
      setMessages((prev) => {
        // Check if message already exists to avoid duplicates
        if (prev.some(m => m.id === newMessage.id)) return prev;
        // Add and sort by created_at
        const updated = [...prev, newMessage];
        return updated.sort((a, b) => 
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
      scrollToBottom();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [chatId]);

  useEffect(() => {
    if (messages.length > 0 && user) {
      markMessagesAsRead(chatId, user.id);
    }
  }, [messages, chatId, user]);

  const fetchChatData = async () => {
    const chatData = await getChatById(chatId);
    if (chatData) {
      setChat(chatData);
      // Set header title
      const otherUser = chatData.buyer_id === user?.id ? chatData.seller : chatData.buyer;
      navigation.setOptions({
        headerTitle: otherUser?.full_name || 'Chat',
      });

      if (user && chatData.buyer_id === user.id && chatData.marketplace_item_id) {
        try {
          const { data: existingRating } = await supabase
            .from('seller_ratings')
            .select('id')
            .eq('seller_id', chatData.seller_id)
            .eq('buyer_id', user.id)
            .eq('marketplace_item_id', chatData.marketplace_item_id)
            .maybeSingle();

          setCanRateSeller(!existingRating && chatData.marketplace_item?.seller_id !== user.id);
        } catch (error) {
          console.error('Error checking rating availability:', error);
        }
      } else {
        setCanRateSeller(false);
      }
    }
  };

  const fetchMessages = async () => {
    const messagesData = await getChatMessages(chatId);
    // Sort messages by created_at to ensure correct order
    const sortedMessages = messagesData.sort((a, b) => 
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    setMessages(sortedMessages);
    setLoading(false);
    setTimeout(scrollToBottom, 100);
  };

  const notifyRecipientOfMessage = async (preview: string) => {
    if (!user || !chat) return;

    const recipientId = chat.buyer_id === user.id ? chat.seller_id : chat.buyer_id;
    if (!recipientId) return;

    try {
      await sendInstantNotification(
        recipientId,
        'message',
        'New Chat Message',
        preview || 'You have a new chat message.',
        {
          type: 'chat',
          chat_id: chat.id,
          sender_id: user.id,
        },
      );
    } catch (error) {
      console.error('Error sending chat notification:', error);
    }
  };

  const scrollToBottom = () => {
    if (flatListRef.current && messages.length > 0) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || !user) return;

    const messageText = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      const newMessage = await sendMessage(chatId, user.id, messageText);
      if (newMessage) {
        setMessages((prev) => {
          const updated = [...prev, newMessage];
          return updated.sort((a, b) => 
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
        });
        scrollToBottom();
        void notifyRecipientOfMessage(newMessage.message);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      Alert.alert('Error', 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleImagePick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: (ImagePicker as any).MediaType?.IMAGE ?? ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSending(true);
        
        // Upload image to storage
        const imageUrl = await uploadImage(result.assets[0].uri, 'chat-images');
        
        // Send message with image
        if (user) {
          const newMessage = await sendMessage(chatId, user.id, 'ðŸ“· Image', imageUrl);
          if (newMessage) {
            setMessages((prev) => {
              const updated = [...prev, newMessage];
              return updated.sort((a, b) => 
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
            });
            scrollToBottom();
            void notifyRecipientOfMessage(newMessage.message);
          }
        }
        
        setSending(false);
      }
    } catch (error) {
      console.error('Error sending image:', error);
      Alert.alert('Error', 'Failed to send image');
      setSending(false);
    }
  };

  const handleCameraCapture = async () => {
    try {
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();
      if (cameraPermission.status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant camera permission to take photos');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSending(true);
        
        // Upload image to storage
        const imageUrl = await uploadImage(result.assets[0].uri, 'chat-images');
        
        // Send message with image
        if (user) {
          const newMessage = await sendMessage(chatId, user.id, 'ðŸ“· Photo', imageUrl);
          if (newMessage) {
            setMessages((prev) => {
              const updated = [...prev, newMessage];
              return updated.sort((a, b) => 
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
              );
            });
            scrollToBottom();
            void notifyRecipientOfMessage(newMessage.message);
          }
        }
        
        setSending(false);
      }
    } catch (error) {
      console.error('Error capturing photo:', error);
      Alert.alert('Error', 'Failed to capture photo');
      setSending(false);
    }
  };

  const startRecording = async () => {
    if (isStartingRecording || recording) {
      return;
    }

    setIsStartingRecording(true);

    try {
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Please grant microphone permission to record voice notes'
        );
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(newRecording);
      setIsRecording(true);
    } catch (error) {
      console.error('Failed to start recording:', error);
      setRecording(null);
      setIsRecording(false);
      Alert.alert('Error', 'Failed to start recording');
    } finally {
      setIsStartingRecording(false);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    const recordingToStop = recording;
    setRecording(null);

    try {
      setIsRecording(false);
      await recordingToStop.stopAndUnloadAsync();
      const uri = recordingToStop.getURI();

      if (uri && user) {
        setSending(true);
        // Upload voice note to storage
        const voiceUrl = await uploadImage(uri, 'voice-notes');

        // Send message with voice note
        const newMessage = await sendMessage(chatId, user.id, 'ðŸŽ¤ Voice Note', voiceUrl);
        if (newMessage) {
          setMessages((prev) => {
            const updated = [...prev, newMessage];
            return updated.sort((a, b) => 
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
          });
          scrollToBottom();
          void notifyRecipientOfMessage(newMessage.message);
        }
        setSending(false);
      }
    } catch (error) {
      console.error('Failed to stop recording:', error);
      Alert.alert('Error', 'Failed to send voice note');
      setSending(false);
      setIsRecording(false);
    } finally {
      setRecordingDuration(0);
      setIsPaused(false);
    }
  };

  const cancelRecording = async () => {
    if (!recording) return;

    const recordingToCancel = recording;
    setRecording(null);

    try {
      setIsRecording(false);
      await recordingToCancel.stopAndUnloadAsync();
      // Don't upload or send - just discard
    } catch (error) {
      console.error('Failed to cancel recording:', error);
    } finally {
      setRecordingDuration(0);
      setIsPaused(false);
    }
  };

  const togglePauseRecording = async () => {
    if (!recording) return;

    try {
      if (isPaused) {
        await recording.startAsync();
        setIsPaused(false);
      } else {
        await recording.pauseAsync();
        setIsPaused(true);
      }
    } catch (error) {
      console.error('Failed to toggle pause:', error);
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const playVoiceNote = async (uri: string) => {
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true }
      );
      await sound.playAsync();
    } catch (error) {
      console.error('Error playing voice note:', error);
      Alert.alert('Error', 'Failed to play voice note');
    }
  };

  const formatDuration = (millis: number) => {
    const totalSeconds = Math.floor(millis / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const VoiceNotePlayer = ({ uri, isMyMessage }: { uri: string; isMyMessage: boolean }) => {
    const [sound, setSound] = useState<Audio.Sound | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [position, setPosition] = useState(0);
    const [duration, setDuration] = useState(0);

    useEffect(() => {
      return () => {
        if (sound) {
          sound.unloadAsync();
          // Clear global ref if this was the playing sound
          if (currentlyPlayingUriRef.current === uri) {
            currentlyPlayingSoundRef.current = null;
            currentlyPlayingUriRef.current = null;
          }
        }
      };
    }, [sound, uri]);

    // Listen for when another voice note starts playing
    useEffect(() => {
      if (sound && currentlyPlayingUriRef.current !== uri && isPlaying) {
        // Another voice note started, pause this one
        sound.pauseAsync();
        setIsPlaying(false);
      }
    }, [currentlyPlayingUriRef.current]);

    const onPlaybackStatusUpdate = (status: AVPlaybackStatus) => {
      if (status.isLoaded) {
        setPosition(status.positionMillis);
        setDuration(status.durationMillis || 0);
        setIsPlaying(status.isPlaying);
        if (status.didJustFinish) {
          setIsPlaying(false);
          setPosition(0);
          // Clear global ref when finished
          if (currentlyPlayingUriRef.current === uri) {
            currentlyPlayingSoundRef.current = null;
            currentlyPlayingUriRef.current = null;
          }
        }
      }
    };

    const togglePlayback = async () => {
      try {
        // Stop any currently playing voice note first
        if (currentlyPlayingSoundRef.current && currentlyPlayingUriRef.current !== uri) {
          try {
            await currentlyPlayingSoundRef.current.pauseAsync();
          } catch (e) {
            // Sound might already be unloaded
          }
        }

        if (sound) {
          if (isPlaying) {
            await sound.pauseAsync();
            currentlyPlayingSoundRef.current = null;
            currentlyPlayingUriRef.current = null;
          } else {
            await sound.playAsync();
            currentlyPlayingSoundRef.current = sound;
            currentlyPlayingUriRef.current = uri;
          }
        } else {
          const { sound: newSound } = await Audio.Sound.createAsync(
            { uri },
            { shouldPlay: true },
            onPlaybackStatusUpdate
          );
          setSound(newSound);
          currentlyPlayingSoundRef.current = newSound;
          currentlyPlayingUriRef.current = uri;
        }
      } catch (error) {
        console.error('Error playing voice note:', error);
      }
    };

    const otherUser = chat?.buyer_id === user?.id ? chat?.seller : chat?.buyer;
    const avatarUrl = isMyMessage ? user?.avatar_url : otherUser?.avatar_url;

    return (
      <View style={[styles.voiceNoteContainer, { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.15)' : theme.surface }]}>
        <TouchableOpacity onPress={togglePlayback} style={styles.voicePlayButton}>
          <Ionicons 
            name={isPlaying ? 'pause' : 'play'} 
            size={24} 
            color={isMyMessage ? colors.white : colors.primary} 
          />
        </TouchableOpacity>
        
        <View style={styles.voiceNoteSliderContainer}>
          <TouchableOpacity 
            style={styles.voiceNoteProgressBar}
            onPress={(e) => {
              // Simple seek on tap
              if (duration && sound) {
                const progress = e.nativeEvent.locationX / 150; // approximate width
                sound.setPositionAsync(progress * duration);
              }
            }}
            activeOpacity={0.8}
          >
            <View style={[
              styles.voiceNoteProgressTrack,
              { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.3)' : colors.borderGray }
            ]}>
              <View style={[
                styles.voiceNoteProgressFill,
                { 
                  backgroundColor: isMyMessage ? colors.white : colors.primary,
                  width: `${duration ? (position / duration) * 100 : 0}%`
                }
              ]} />
            </View>
          </TouchableOpacity>
          <View style={styles.voiceNoteTimes}>
            <Text style={[styles.voiceNoteTime, { color: isMyMessage ? 'rgba(255,255,255,0.7)' : theme.textSecondary }]}>
              {formatDuration(position)}
            </Text>
            <Text style={[styles.voiceNoteTime, { color: isMyMessage ? 'rgba(255,255,255,0.7)' : theme.textSecondary }]}>
              {formatDuration(duration)}
            </Text>
          </View>
        </View>

        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.voiceNoteAvatar} />
        ) : (
          <View style={[styles.voiceNoteAvatarPlaceholder, { backgroundColor: isMyMessage ? 'rgba(255,255,255,0.2)' : colors.primaryMuted }]}>
            <Ionicons name="person" size={16} color={isMyMessage ? colors.white : colors.primary} />
          </View>
        )}
      </View>
    );
  };

  const renderMessageStatus = (item: ChatMessage) => {
    if (item.read) {
      // Double blue ticks - read
      return (
        <Ionicons name="checkmark-done" size={16} color={colors.primary} />
      );
    } else if (item.delivered) {
      // Double gray ticks - delivered
      return (
        <Ionicons name="checkmark-done" size={16} color="rgba(255,255,255,0.7)" />
      );
    } else {
      // Single gray tick - sent
      return (
        <Ionicons name="checkmark" size={16} color="rgba(255,255,255,0.7)" />
      );
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isMyMessage = item.sender_id === user?.id;
    const isVoiceNote = item.message.includes('ðŸŽ¤ Voice Note');
    const isImage = item.message.includes('ðŸ“· Image') || item.message.includes('ðŸ“· Photo');

    return (
      <View
        style={[
          styles.messageContainer,
          isMyMessage ? styles.myMessageContainer : styles.theirMessageContainer,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isMyMessage
              ? styles.myMessageBubble
              : [styles.theirMessageBubble, { backgroundColor: theme.card }],
          ]}
        >
          {item.image_url && isImage && (
            <TouchableOpacity onPress={() => setSelectedImage(item.image_url || null)}>
              <Image source={{ uri: item.image_url }} style={styles.messageImage} />
            </TouchableOpacity>
          )}

          {item.image_url && isVoiceNote ? (
            <VoiceNotePlayer uri={item.image_url} isMyMessage={isMyMessage} />
          ) : !isImage && (
            <Text
              style={[
                styles.messageText,
                isMyMessage
                  ? styles.myMessageText
                  : { color: theme.text },
              ]}
            >
              {item.message}
            </Text>
          )}
        </View>
        
        <View style={[
          styles.messageStatusRow,
          isMyMessage ? styles.myMessageStatusRow : styles.theirMessageStatusRow,
        ]}>
          <Text
            style={[
              styles.messageTimeOutside,
              { color: theme.textSecondary },
            ]}
          >
            {formatTime(item.created_at)}
          </Text>
          {isMyMessage && (
            <View style={styles.messageStatusContainer}>
              {renderMessageStatus(item)}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderHeader = () => {
    if (!chat?.marketplace_item) return null;

    return (
      <TouchableOpacity
        style={[styles.chatHeader, { backgroundColor: theme.card }]}
        onPress={() =>
          navigation.navigate('MarketplaceDetail', { itemId: chat.marketplace_item?.id })
        }
      >
        <Image
          source={{ uri: chat.marketplace_item.images[0] }}
          style={styles.headerImage}
        />
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
            {chat.marketplace_item.title}
          </Text>
          <Text style={[styles.headerPrice, { color: colors.primary }]}>
            K{chat.marketplace_item.price}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
      </TouchableOpacity>
    );
  };

  // No 'bottom' edge here â€” the input bar applies the bottom inset itself via
  // useChatKeyboard, so it can drop it while the keyboard is up.
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      {/* Full Screen Image Viewer Modal */}
      <Modal
        visible={!!selectedImage}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedImage(null)}
      >
        <View style={styles.imageViewerModal}>
          <TouchableOpacity 
            style={styles.imageViewerCloseButton}
            onPress={() => setSelectedImage(null)}
          >
            <Ionicons name="close" size={28} color={colors.white} />
          </TouchableOpacity>
          {selectedImage && (
            <Image 
              source={{ uri: selectedImage }} 
              style={styles.fullScreenImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>

      <KeyboardAvoidingView
        style={[{ flex: 1 }, { paddingBottom: keyboardOffset }]}
        behavior={kbBehavior}
        keyboardVerticalOffset={kbOffset}
      >
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* Header with back button and call buttons */}
      <View style={[styles.topHeader, { backgroundColor: theme.background }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        
        {/* Profile Avatar */}
        {(() => {
          const otherUser = chat?.buyer_id === user?.id ? chat?.seller : chat?.buyer;
          return otherUser?.avatar_url ? (
            <Image source={{ uri: otherUser.avatar_url }} style={styles.headerAvatar} />
          ) : (
            <View style={[styles.headerAvatarPlaceholder, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="person" size={20} color={colors.primary} />
            </View>
          );
        })()}
        
        <View style={styles.headerUserInfo}>
          <Text style={[styles.headerUserName, { color: theme.text }]}>
            {chat?.buyer_id === user?.id
              ? chat?.seller?.full_name
              : chat?.buyer?.full_name}
          </Text>
        </View>
        <View style={styles.headerCallButtons}>
          <TouchableOpacity
            style={[styles.callButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.textSecondary }]}
            onPress={() => {
              const otherUser = chat?.buyer_id === user?.id ? chat?.seller : chat?.buyer;
              if (user && chat && otherUser) {
                handleChatCall(
                  chat.id,
                  user.id,
                  user.full_name,
                  otherUser.id,
                  otherUser.full_name,
                  otherUser.phone,
                  'video',
                  navigation
                );
              }
            }}
          >
            <Ionicons name="videocam-outline" size={20} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.callButton, { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.textSecondary }]}
            onPress={() => {
              const otherUser = chat?.buyer_id === user?.id ? chat?.seller : chat?.buyer;
              if (user && chat && otherUser) {
                handleChatCall(
                  chat.id,
                  user.id,
                  user.full_name,
                  otherUser.id,
                  otherUser.full_name,
                  otherUser.phone,
                  'voice',
                  navigation
                );
              }
            }}
          >
            <Ionicons name="call-outline" size={20} color={theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messagesList}
        ListHeaderComponent={renderHeader}
        onContentSizeChange={scrollToBottom}
        onLayout={scrollToBottom}
        keyboardShouldPersistTaps="handled"
      />

      {canRateSeller && chat?.marketplace_item && (
        <TouchableOpacity
          style={[styles.rateSellerBanner, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() =>
            navigation.navigate('RateSeller', {
              sellerId: chat.seller_id,
              sellerName: chat.seller?.full_name || 'Seller',
              marketplaceItemId: chat.marketplace_item_id,
            })
          }
        >
          <Ionicons name="star" size={20} color={colors.warning} />
          <View style={styles.rateSellerTextContainer}>
            <Text style={[styles.rateSellerTitle, { color: theme.text }]}>Rate this Seller</Text>
            <Text style={[styles.rateSellerSubtitle, { color: theme.textSecondary }]}>Share your experience and help others</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      )}

        {/* Attachment Menu - appears above input */}
        {showAttachmentMenu && (
          <View style={[styles.attachmentMenuOverlay, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
            <View style={styles.attachmentMenuGrid}>
              <TouchableOpacity 
                style={styles.attachmentMenuItem}
                onPress={() => {
                  setShowAttachmentMenu(false);
                  handleImagePick();
                }}
              >
                <View style={[styles.attachmentMenuIcon, { backgroundColor: '#7C4DFF' }]}>
                  <Ionicons name="document" size={24} color={colors.white} />
                </View>
                <Text style={[styles.attachmentMenuLabel, { color: theme.textSecondary }]}>Document</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.attachmentMenuItem}
                onPress={() => {
                  setShowAttachmentMenu(false);
                  handleCameraCapture();
                }}
              >
                <View style={[styles.attachmentMenuIcon, { backgroundColor: '#E91E63' }]}>
                  <Ionicons name="camera" size={24} color={colors.white} />
                </View>
                <Text style={[styles.attachmentMenuLabel, { color: theme.textSecondary }]}>Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.attachmentMenuItem}
                onPress={() => {
                  setShowAttachmentMenu(false);
                  handleImagePick();
                }}
              >
                <View style={[styles.attachmentMenuIcon, { backgroundColor: '#9C27B0' }]}>
                  <Ionicons name="images" size={24} color={colors.white} />
                </View>
                <Text style={[styles.attachmentMenuLabel, { color: theme.textSecondary }]}>Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.attachmentMenuItem}
                onPress={() => {
                  setShowAttachmentMenu(false);
                  Alert.alert('Coming Soon', 'Audio file sharing will be available in the next app update.');
                }}
              >
                <View style={[styles.attachmentMenuIcon, { backgroundColor: '#FF5722' }]}>
                  <Ionicons name="musical-notes" size={24} color={colors.white} />
                </View>
                <Text style={[styles.attachmentMenuLabel, { color: theme.textSecondary }]}>Audio</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.attachmentMenuItem}
                onPress={() => {
                  setShowAttachmentMenu(false);
                  Alert.alert('Coming Soon', 'Contact sharing will be available in the next app update.');
                }}
              >
                <View style={[styles.attachmentMenuIcon, { backgroundColor: '#2196F3' }]}>
                  <Ionicons name="person" size={24} color={colors.white} />
                </View>
                <Text style={[styles.attachmentMenuLabel, { color: theme.textSecondary }]}>Contact</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Input Area */}
        <View
          style={[
            styles.inputContainer,
            { backgroundColor: theme.background, paddingBottom: spacing.md + inputBottomPadding },
          ]}
        >
          {!isRecording ? (
            <>
              <View style={[styles.inputWrapper, { backgroundColor: isDarkMode ? theme.card : '#f0f0f0' }]}>
                <TouchableOpacity 
                  style={styles.emojiButton}
                  onPress={() => setShowEmojiPicker(!showEmojiPicker)}
                >
                  <Ionicons 
                    name={showEmojiPicker ? "close" : "happy-outline"} 
                    size={24} 
                    color={showEmojiPicker ? colors.primary : theme.textSecondary} 
                  />
                </TouchableOpacity>

                <TextInput
                  style={[styles.input, { color: theme.text }]}
                  placeholder="Message"
                  placeholderTextColor={theme.textSecondary}
                  value={inputText}
                  onChangeText={setInputText}
                  multiline
                  maxLength={1000}
                  onFocus={() => setShowEmojiPicker(false)}
                />

                <TouchableOpacity
                  style={styles.attachButton}
                  onPress={() => {
                    setShowAttachmentMenu(!showAttachmentMenu);
                    setShowEmojiPicker(false);
                  }}
                  disabled={sending || isRecording}
                >
                  <Ionicons name="attach" size={24} color={showAttachmentMenu ? colors.primary : theme.textSecondary} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cameraButton}
                  onPress={() => {
                    setShowAttachmentMenu(false);
                    handleCameraCapture();
                  }}
                  disabled={sending || isRecording}
                >
                  <Ionicons name="camera-outline" size={24} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>

              {inputText.trim() ? (
                <TouchableOpacity
                  style={[
                    styles.sendButton,
                    sending && styles.sendButtonDisabled,
                  ]}
                  onPress={handleSend}
                  disabled={sending}
                >
                  <Ionicons
                    name="send"
                    size={20}
                    color={colors.white}
                  />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.micButton}
                  onPress={startRecording}
                  disabled={sending}
                >
                  <Ionicons name="mic" size={24} color={colors.white} />
                </TouchableOpacity>
              )}
            </>
          ) : (
            /* Recording Mode - replaces input area */
            <>
              <TouchableOpacity
                style={styles.recordingDeleteBtn}
                onPress={cancelRecording}
              >
                <Ionicons name="trash" size={24} color={colors.error} />
              </TouchableOpacity>

              <View style={[styles.recordingInputWrapper, { backgroundColor: isDarkMode ? theme.card : '#f0f0f0' }]}>
                <View style={styles.recordingDot} />
                <Text style={[styles.recordingDuration, { color: theme.text }]}>
                  {Math.floor(recordingDuration / 60)}:{(recordingDuration % 60).toString().padStart(2, '0')}
                </Text>
                <View style={styles.recordingWaveContainer}>
                  <View style={[styles.recordingWave, { backgroundColor: colors.error }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 16 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 24 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 12 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 20 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 8 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error, height: 16 }]} />
                  <View style={[styles.recordingWave, { backgroundColor: colors.error }]} />
                </View>
              </View>

              <TouchableOpacity
                style={styles.sendButton}
                onPress={stopRecording}
              >
                <Ionicons name="send" size={20} color={colors.white} />
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Emoji Picker */}
        {showEmojiPicker && (
          <View style={[styles.emojiPickerContainer, { backgroundColor: isDarkMode ? theme.card : '#f5f5f5' }]}>
            {/* Category Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiCategoryTabs}>
              {[
                { icon: 'happy-outline', label: 'Smileys' },
                { icon: 'hand-left-outline', label: 'Gestures' },
                { icon: 'heart-outline', label: 'Love' },
                { icon: 'paw-outline', label: 'Animals' },
                { icon: 'fast-food-outline', label: 'Food' },
                { icon: 'football-outline', label: 'Activities' },
                { icon: 'car-outline', label: 'Travel' },
                { icon: 'bulb-outline', label: 'Objects' },
              ].map((cat, i) => (
                <TouchableOpacity key={i} style={styles.emojiCategoryTab}>
                  <Ionicons name={cat.icon as any} size={20} color={theme.textSecondary} />
                </TouchableOpacity>
              ))}
            </ScrollView>
            
            <ScrollView style={styles.emojiScrollContainer} showsVerticalScrollIndicator={false}>
              {/* Smileys & Emotion */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Smileys & Emotion</Text>
              <View style={styles.emojiGrid}>
                {['ðŸ˜€', 'ðŸ˜ƒ', 'ðŸ˜„', 'ðŸ˜', 'ðŸ˜†', 'ðŸ˜…', 'ðŸ¤£', 'ðŸ˜‚', 'ðŸ™‚', 'ðŸ˜Š', 'ðŸ˜‡', 'ðŸ¥°', 'ðŸ˜', 'ðŸ¤©', 'ðŸ˜˜', 'ðŸ˜—', 'ðŸ˜š', 'ðŸ˜™', 'ðŸ¥²', 'ðŸ˜‹', 'ðŸ˜›', 'ðŸ˜œ', 'ðŸ¤ª', 'ðŸ˜', 'ðŸ¤‘', 'ðŸ¤—', 'ðŸ¤­', 'ðŸ¤«', 'ðŸ¤”', 'ðŸ¤', 'ðŸ¤¨', 'ðŸ˜', 'ðŸ˜‘', 'ðŸ˜¶', 'ðŸ˜', 'ðŸ˜’', 'ðŸ™„', 'ðŸ˜¬', 'ðŸ¤¥', 'ðŸ˜Œ', 'ðŸ˜”', 'ðŸ˜ª', 'ðŸ¤¤', 'ðŸ˜´', 'ðŸ˜·', 'ðŸ¤’', 'ðŸ¤•', 'ðŸ¤¢', 'ðŸ¤®', 'ðŸ¤§', 'ðŸ¥µ', 'ðŸ¥¶', 'ðŸ¥´', 'ðŸ˜µ', 'ðŸ¤¯', 'ðŸ¤ ', 'ðŸ¥³', 'ðŸ¥¸', 'ðŸ˜Ž', 'ðŸ¤“', 'ðŸ§', 'ðŸ˜•', 'ðŸ˜Ÿ', 'ðŸ™', 'â˜¹ï¸', 'ðŸ˜®', 'ðŸ˜¯', 'ðŸ˜²', 'ðŸ˜³', 'ðŸ¥º', 'ðŸ˜¦', 'ðŸ˜§', 'ðŸ˜¨', 'ðŸ˜°', 'ðŸ˜¥', 'ðŸ˜¢', 'ðŸ˜­', 'ðŸ˜±', 'ðŸ˜–', 'ðŸ˜£', 'ðŸ˜ž', 'ðŸ˜“', 'ðŸ˜©', 'ðŸ˜«', 'ðŸ¥±', 'ðŸ˜¤', 'ðŸ˜¡', 'ðŸ˜ ', 'ðŸ¤¬', 'ðŸ˜ˆ', 'ðŸ‘¿', 'ðŸ’€', 'â˜ ï¸', 'ðŸ’©', 'ðŸ¤¡', 'ðŸ‘¹', 'ðŸ‘º', 'ðŸ‘»', 'ðŸ‘½', 'ðŸ‘¾', 'ðŸ¤–'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Gestures & People */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Gestures & People</Text>
              <View style={styles.emojiGrid}>
                {['ðŸ‘‹', 'ðŸ¤š', 'ðŸ–ï¸', 'âœ‹', 'ðŸ––', 'ðŸ‘Œ', 'ðŸ¤Œ', 'ðŸ¤', 'âœŒï¸', 'ðŸ¤ž', 'ðŸ¤Ÿ', 'ðŸ¤˜', 'ðŸ¤™', 'ðŸ‘ˆ', 'ðŸ‘‰', 'ðŸ‘†', 'ðŸ–•', 'ðŸ‘‡', 'â˜ï¸', 'ðŸ‘', 'ðŸ‘Ž', 'âœŠ', 'ðŸ‘Š', 'ðŸ¤›', 'ðŸ¤œ', 'ðŸ‘', 'ðŸ™Œ', 'ðŸ‘', 'ðŸ¤²', 'ðŸ¤', 'ðŸ™', 'âœï¸', 'ðŸ’…', 'ðŸ¤³', 'ðŸ’ª', 'ðŸ¦¾', 'ðŸ¦¿', 'ðŸ¦µ', 'ðŸ¦¶', 'ðŸ‘‚', 'ðŸ¦»', 'ðŸ‘ƒ', 'ðŸ§ ', 'ðŸ«€', 'ðŸ«', 'ðŸ¦·', 'ðŸ¦´', 'ðŸ‘€', 'ðŸ‘ï¸', 'ðŸ‘…', 'ðŸ‘„', 'ðŸ‘¶', 'ðŸ§’', 'ðŸ‘¦', 'ðŸ‘§', 'ðŸ§‘', 'ðŸ‘±', 'ðŸ‘¨', 'ðŸ§”', 'ðŸ‘©', 'ðŸ§“', 'ðŸ‘´', 'ðŸ‘µ', 'ðŸ™', 'ðŸ™Ž', 'ðŸ™…', 'ðŸ™†', 'ðŸ’', 'ðŸ™‹', 'ðŸ§', 'ðŸ™‡', 'ðŸ¤¦', 'ðŸ¤·', 'ðŸ‘®', 'ðŸ•µï¸', 'ðŸ’‚', 'ðŸ¥·', 'ðŸ‘·', 'ðŸ¤´', 'ðŸ‘¸', 'ðŸ‘³', 'ðŸ‘²', 'ðŸ§•', 'ðŸ¤µ', 'ðŸ‘°', 'ðŸ¤°', 'ðŸ¤±', 'ðŸ‘¼', 'ðŸŽ…', 'ðŸ¤¶', 'ðŸ¦¸', 'ðŸ¦¹', 'ðŸ§™', 'ðŸ§š', 'ðŸ§›', 'ðŸ§œ', 'ðŸ§', 'ðŸ§ž', 'ðŸ§Ÿ', 'ðŸ’†', 'ðŸ’‡', 'ðŸš¶', 'ðŸ§', 'ðŸ§Ž', 'ðŸƒ', 'ðŸ’ƒ', 'ðŸ•º', 'ðŸ•´ï¸', 'ðŸ‘¯', 'ðŸ§–', 'ðŸ§—', 'ðŸ¤¸', 'ðŸŒï¸', 'ðŸ‡', 'â›·ï¸', 'ðŸ‚', 'ðŸ‹ï¸', 'ðŸ¤¼', 'ðŸ¤½', 'ðŸ¤¾', 'ðŸ¤º', 'â›¹ï¸', 'ðŸŠ', 'ðŸš£', 'ðŸ§˜', 'ðŸ›€', 'ðŸ›Œ'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Hearts & Love */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Hearts & Love</Text>
              <View style={styles.emojiGrid}>
                {['â¤ï¸', 'ðŸ§¡', 'ðŸ’›', 'ðŸ’š', 'ðŸ’™', 'ðŸ’œ', 'ðŸ–¤', 'ðŸ¤', 'ðŸ¤Ž', 'ðŸ’”', 'â£ï¸', 'ðŸ’•', 'ðŸ’ž', 'ðŸ’“', 'ðŸ’—', 'ðŸ’–', 'ðŸ’˜', 'ðŸ’', 'ðŸ’Ÿ', 'â™¥ï¸', 'ðŸ’‹', 'ðŸ’Œ', 'ðŸ’', 'ðŸŒ¹', 'ðŸ¥€', 'ðŸŒ·', 'ðŸŒ¸', 'ðŸ’®', 'ðŸµï¸', 'ðŸŒº', 'ðŸŒ»', 'ðŸŒ¼', 'ðŸ’‘', 'ðŸ‘©â€â¤ï¸â€ðŸ‘¨', 'ðŸ‘¨â€â¤ï¸â€ðŸ‘¨', 'ðŸ‘©â€â¤ï¸â€ðŸ‘©', 'ðŸ’', 'ðŸ‘©â€â¤ï¸â€ðŸ’‹â€ðŸ‘¨', 'ðŸ‘¨â€â¤ï¸â€ðŸ’‹â€ðŸ‘¨', 'ðŸ‘©â€â¤ï¸â€ðŸ’‹â€ðŸ‘©', 'ðŸ‘ª', 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘¦', 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘§', 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘§â€ðŸ‘¦', 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘¦â€ðŸ‘¦', 'ðŸ‘¨â€ðŸ‘©â€ðŸ‘§â€ðŸ‘§'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Animals & Nature */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Animals & Nature</Text>
              <View style={styles.emojiGrid}>
                {['ðŸ¶', 'ðŸ±', 'ðŸ­', 'ðŸ¹', 'ðŸ°', 'ðŸ¦Š', 'ðŸ»', 'ðŸ¼', 'ðŸ»â€â„ï¸', 'ðŸ¨', 'ðŸ¯', 'ðŸ¦', 'ðŸ®', 'ðŸ·', 'ðŸ½', 'ðŸ¸', 'ðŸµ', 'ðŸ™ˆ', 'ðŸ™‰', 'ðŸ™Š', 'ðŸ’', 'ðŸ”', 'ðŸ§', 'ðŸ¦', 'ðŸ¤', 'ðŸ£', 'ðŸ¥', 'ðŸ¦†', 'ðŸ¦…', 'ðŸ¦‰', 'ðŸ¦‡', 'ðŸº', 'ðŸ—', 'ðŸ´', 'ðŸ¦„', 'ðŸ', 'ðŸª±', 'ðŸ›', 'ðŸ¦‹', 'ðŸŒ', 'ðŸž', 'ðŸœ', 'ðŸª°', 'ðŸª²', 'ðŸª³', 'ðŸ¦Ÿ', 'ðŸ¦—', 'ðŸ•·ï¸', 'ðŸ•¸ï¸', 'ðŸ¦‚', 'ðŸ¢', 'ðŸ', 'ðŸ¦Ž', 'ðŸ¦–', 'ðŸ¦•', 'ðŸ™', 'ðŸ¦‘', 'ðŸ¦', 'ðŸ¦ž', 'ðŸ¦€', 'ðŸ¡', 'ðŸ ', 'ðŸŸ', 'ðŸ¬', 'ðŸ³', 'ðŸ‹', 'ðŸ¦ˆ', 'ðŸŠ', 'ðŸ…', 'ðŸ†', 'ðŸ¦“', 'ðŸ¦', 'ðŸ¦§', 'ðŸ¦£', 'ðŸ˜', 'ðŸ¦›', 'ðŸ¦', 'ðŸª', 'ðŸ«', 'ðŸ¦’', 'ðŸ¦˜', 'ðŸ¦¬', 'ðŸƒ', 'ðŸ‚', 'ðŸ„', 'ðŸŽ', 'ðŸ–', 'ðŸ', 'ðŸ‘', 'ðŸ¦™', 'ðŸ', 'ðŸ¦Œ', 'ðŸ•', 'ðŸ©', 'ðŸ¦®', 'ðŸ•â€ðŸ¦º', 'ðŸˆ', 'ðŸˆâ€â¬›', 'ðŸª¶', 'ðŸ“', 'ðŸ¦ƒ', 'ðŸ¦¤', 'ðŸ¦š', 'ðŸ¦œ', 'ðŸ¦¢', 'ðŸ¦©', 'ðŸ•Šï¸', 'ðŸ‡', 'ðŸ¦', 'ðŸ¦¨', 'ðŸ¦¡', 'ðŸ¦«', 'ðŸ¦¦', 'ðŸ¦¥', 'ðŸ', 'ðŸ€', 'ðŸ¿ï¸', 'ðŸ¦”'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Food & Drink */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Food & Drink</Text>
              <View style={styles.emojiGrid}>
                {['ðŸ', 'ðŸŽ', 'ðŸ', 'ðŸŠ', 'ðŸ‹', 'ðŸŒ', 'ðŸ‰', 'ðŸ‡', 'ðŸ“', 'ðŸ«', 'ðŸˆ', 'ðŸ’', 'ðŸ‘', 'ðŸ¥­', 'ðŸ', 'ðŸ¥¥', 'ðŸ¥', 'ðŸ…', 'ðŸ†', 'ðŸ¥‘', 'ðŸ¥¦', 'ðŸ¥¬', 'ðŸ¥’', 'ðŸŒ¶ï¸', 'ðŸ«‘', 'ðŸŒ½', 'ðŸ¥•', 'ðŸ«’', 'ðŸ§„', 'ðŸ§…', 'ðŸ¥”', 'ðŸ ', 'ðŸ¥', 'ðŸ¥¯', 'ðŸž', 'ðŸ¥–', 'ðŸ¥¨', 'ðŸ§€', 'ðŸ¥š', 'ðŸ³', 'ðŸ§ˆ', 'ðŸ¥ž', 'ðŸ§‡', 'ðŸ¥“', 'ðŸ¥©', 'ðŸ—', 'ðŸ–', 'ðŸ¦´', 'ðŸŒ­', 'ðŸ”', 'ðŸŸ', 'ðŸ•', 'ðŸ«“', 'ðŸ¥ª', 'ðŸ¥™', 'ðŸ§†', 'ðŸŒ®', 'ðŸŒ¯', 'ðŸ«”', 'ðŸ¥—', 'ðŸ¥˜', 'ðŸ«•', 'ðŸ¥«', 'ðŸ', 'ðŸœ', 'ðŸ²', 'ðŸ›', 'ðŸ£', 'ðŸ±', 'ðŸ¥Ÿ', 'ðŸ¦ª', 'ðŸ¤', 'ðŸ™', 'ðŸš', 'ðŸ˜', 'ðŸ¥', 'ðŸ¥ ', 'ðŸ¥®', 'ðŸ¢', 'ðŸ¡', 'ðŸ§', 'ðŸ¨', 'ðŸ¦', 'ðŸ¥§', 'ðŸ§', 'ðŸ°', 'ðŸŽ‚', 'ðŸ®', 'ðŸ­', 'ðŸ¬', 'ðŸ«', 'ðŸ¿', 'ðŸ©', 'ðŸª', 'ðŸŒ°', 'ðŸ¥œ', 'ðŸ¯', 'ðŸ¥›', 'ðŸ¼', 'ðŸ«–', 'â˜•', 'ðŸµ', 'ðŸ§ƒ', 'ðŸ¥¤', 'ðŸ§‹', 'ðŸ¶', 'ðŸº', 'ðŸ»', 'ðŸ¥‚', 'ðŸ·', 'ðŸ¥ƒ', 'ðŸ¸', 'ðŸ¹', 'ðŸ§‰', 'ðŸ¾', 'ðŸ§Š'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Activities & Sports */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Activities & Sports</Text>
              <View style={styles.emojiGrid}>
                {['âš½', 'ðŸ€', 'ðŸˆ', 'âš¾', 'ðŸ¥Ž', 'ðŸŽ¾', 'ðŸ', 'ðŸ‰', 'ðŸ¥', 'ðŸŽ±', 'ðŸª€', 'ðŸ“', 'ðŸ¸', 'ðŸ’', 'ðŸ‘', 'ðŸ¥', 'ðŸ', 'ðŸªƒ', 'ðŸ¥…', 'â›³', 'ðŸª', 'ðŸ¹', 'ðŸŽ£', 'ðŸ¤¿', 'ðŸ¥Š', 'ðŸ¥‹', 'ðŸŽ½', 'ðŸ›¹', 'ðŸ›¼', 'ðŸ›·', 'â›¸ï¸', 'ðŸ¥Œ', 'ðŸŽ¿', 'â›·ï¸', 'ðŸ‚', 'ðŸª‚', 'ðŸ‹ï¸', 'ðŸ¤¼', 'ðŸ¤¸', 'â›¹ï¸', 'ðŸ¤º', 'ðŸ¤¾', 'ðŸŒï¸', 'ðŸ‡', 'ðŸ§˜', 'ðŸ„', 'ðŸŠ', 'ðŸ¤½', 'ðŸš£', 'ðŸ§—', 'ðŸš´', 'ðŸšµ', 'ðŸŽª', 'ðŸŽ­', 'ðŸŽ¨', 'ðŸŽ¬', 'ðŸŽ¤', 'ðŸŽ§', 'ðŸŽ¼', 'ðŸŽ¹', 'ðŸ¥', 'ðŸª˜', 'ðŸŽ·', 'ðŸŽº', 'ðŸª—', 'ðŸŽ¸', 'ðŸª•', 'ðŸŽ»', 'ðŸŽ²', 'â™Ÿï¸', 'ðŸŽ¯', 'ðŸŽ³', 'ðŸŽ®', 'ðŸŽ°', 'ðŸ§©', 'ðŸŽ', 'ðŸŽ€', 'ðŸŽŠ', 'ðŸŽ‰', 'ðŸŽˆ', 'ðŸª„', 'ðŸª…', 'ðŸŽ', 'ðŸŽ', 'ðŸŽŽ', 'ðŸŽ‘', 'ðŸŽƒ', 'ðŸŽ„', 'ðŸŽ‹', 'ðŸŽ', 'âœ¨', 'ðŸŽ†', 'ðŸŽ‡', 'ðŸ§¨', 'ðŸ†', 'ðŸ…', 'ðŸ¥‡', 'ðŸ¥ˆ', 'ðŸ¥‰', 'âš½', 'ðŸŽ–ï¸', 'ðŸµï¸', 'ðŸŽ—ï¸'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Travel & Places */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Travel & Places</Text>
              <View style={styles.emojiGrid}>
                {['ðŸš—', 'ðŸš•', 'ðŸš™', 'ðŸšŒ', 'ðŸšŽ', 'ðŸŽï¸', 'ðŸš“', 'ðŸš‘', 'ðŸš’', 'ðŸš', 'ðŸ›»', 'ðŸšš', 'ðŸš›', 'ðŸšœ', 'ðŸï¸', 'ðŸ›µ', 'ðŸš²', 'ðŸ›´', 'ðŸ›¹', 'ðŸ›¼', 'ðŸš', 'ðŸ›¸', 'âœˆï¸', 'ðŸ›©ï¸', 'ðŸ›«', 'ðŸ›¬', 'ðŸª‚', 'ðŸ’º', 'ðŸš€', 'ðŸ›°ï¸', 'ðŸš¢', 'â›µ', 'ðŸ›¶', 'ðŸš¤', 'ðŸ›¥ï¸', 'â›´ï¸', 'ðŸš‚', 'ðŸšƒ', 'ðŸš„', 'ðŸš…', 'ðŸš†', 'ðŸš‡', 'ðŸšˆ', 'ðŸš‰', 'ðŸšŠ', 'ðŸš', 'ðŸšž', 'ðŸš‹', 'ðŸšŒ', 'ðŸ›¤ï¸', 'ðŸ ', 'ðŸ¡', 'ðŸ¢', 'ðŸ£', 'ðŸ¤', 'ðŸ¥', 'ðŸ¦', 'ðŸ¨', 'ðŸ©', 'ðŸª', 'ðŸ«', 'ðŸ¬', 'ðŸ­', 'ðŸ¯', 'ðŸ°', 'ðŸ’’', 'ðŸ—¼', 'ðŸ—½', 'â›ª', 'ðŸ•Œ', 'ðŸ›•', 'ðŸ•', 'â›©ï¸', 'ðŸ•‹', 'â›²', 'â›º', 'ðŸŒ', 'ðŸŒƒ', 'ðŸ™ï¸', 'ðŸŒ„', 'ðŸŒ…', 'ðŸŒ†', 'ðŸŒ‡', 'ðŸŒ‰', 'ðŸŽ ', 'ðŸŽ¡', 'ðŸŽ¢', 'ðŸ’ˆ', 'ðŸŽª', 'ðŸ—ºï¸', 'ðŸ—¾', 'ðŸ§­', 'ðŸ”ï¸', 'â›°ï¸', 'ðŸŒ‹', 'ðŸ—»', 'ðŸ•ï¸', 'ðŸ–ï¸', 'ðŸœï¸', 'ðŸï¸', 'ðŸžï¸'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Objects */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Objects</Text>
              <View style={styles.emojiGrid}>
                {['âŒš', 'ðŸ“±', 'ðŸ“²', 'ðŸ’»', 'âŒ¨ï¸', 'ðŸ–¥ï¸', 'ðŸ–¨ï¸', 'ðŸ–±ï¸', 'ðŸ–²ï¸', 'ðŸ’½', 'ðŸ’¾', 'ðŸ’¿', 'ðŸ“€', 'ðŸ“¼', 'ðŸ“·', 'ðŸ“¸', 'ðŸ“¹', 'ðŸŽ¥', 'ðŸ“½ï¸', 'ðŸŽžï¸', 'ðŸ“ž', 'â˜Žï¸', 'ðŸ“Ÿ', 'ðŸ“ ', 'ðŸ“º', 'ðŸ“»', 'ðŸŽ™ï¸', 'ðŸŽšï¸', 'ðŸŽ›ï¸', 'ðŸ§­', 'â±ï¸', 'â²ï¸', 'â°', 'ðŸ•°ï¸', 'âŒ›', 'â³', 'ðŸ“¡', 'ðŸ”‹', 'ðŸ”Œ', 'ðŸ’¡', 'ðŸ”¦', 'ðŸ•¯ï¸', 'ðŸª”', 'ðŸ§¯', 'ðŸ›¢ï¸', 'ðŸ’¸', 'ðŸ’µ', 'ðŸ’´', 'ðŸ’¶', 'ðŸ’·', 'ðŸª™', 'ðŸ’°', 'ðŸ’³', 'ðŸ’Ž', 'âš–ï¸', 'ðŸªœ', 'ðŸ§°', 'ðŸª›', 'ðŸ”§', 'ðŸ”¨', 'âš’ï¸', 'ðŸ› ï¸', 'â›ï¸', 'ðŸªš', 'ðŸ”©', 'âš™ï¸', 'ðŸª¤', 'ðŸ§±', 'â›“ï¸', 'ðŸ§²', 'ðŸ”«', 'ðŸ’£', 'ðŸ§¨', 'ðŸª“', 'ðŸ”ª', 'ðŸ—¡ï¸', 'âš”ï¸', 'ðŸ›¡ï¸', 'ðŸš¬', 'âš°ï¸', 'ðŸª¦', 'âš±ï¸', 'ðŸº', 'ðŸ”®', 'ðŸ“¿', 'ðŸ§¿', 'ðŸ’ˆ', 'âš—ï¸', 'ðŸ”­', 'ðŸ”¬', 'ðŸ•³ï¸', 'ðŸ©¹', 'ðŸ©º', 'ðŸ’Š', 'ðŸ’‰', 'ðŸ©¸', 'ðŸ§¬', 'ðŸ¦ ', 'ðŸ§«', 'ðŸ§ª', 'ðŸŒ¡ï¸', 'ðŸ§¹', 'ðŸª ', 'ðŸ§º', 'ðŸ§»', 'ðŸš½', 'ðŸš°', 'ðŸš¿', 'ðŸ›', 'ðŸ›€', 'ðŸ§¼', 'ðŸª¥', 'ðŸª’', 'ðŸ§½', 'ðŸª£', 'ðŸ§´', 'ðŸ›Žï¸', 'ðŸ”‘', 'ðŸ—ï¸', 'ðŸšª', 'ðŸª‘', 'ðŸ›‹ï¸', 'ðŸ›ï¸', 'ðŸ›Œ', 'ðŸ§¸', 'ðŸª†', 'ðŸ–¼ï¸', 'ðŸªž', 'ðŸªŸ', 'ðŸ›ï¸', 'ðŸ›’', 'ðŸŽ', 'ðŸŽˆ', 'ðŸŽ', 'ðŸŽ€', 'ðŸª„', 'ðŸª…', 'ðŸŽŠ', 'ðŸŽ‰', 'ðŸŽŽ', 'ðŸ®', 'ðŸŽ', 'ðŸ§§', 'âœ‰ï¸', 'ðŸ“©', 'ðŸ“¨', 'ðŸ“§', 'ðŸ’Œ', 'ðŸ“¥', 'ðŸ“¤', 'ðŸ“¦', 'ðŸ·ï¸', 'ðŸª§', 'ðŸ“ª', 'ðŸ“«', 'ðŸ“¬', 'ðŸ“­', 'ðŸ“®', 'ðŸ“¯', 'ðŸ“œ', 'ðŸ“ƒ', 'ðŸ“„', 'ðŸ“‘', 'ðŸ§¾', 'ðŸ“Š', 'ðŸ“ˆ', 'ðŸ“‰', 'ðŸ—’ï¸', 'ðŸ—“ï¸', 'ðŸ“†', 'ðŸ“…', 'ðŸ—‘ï¸', 'ðŸ“‡', 'ðŸ—ƒï¸', 'ðŸ—³ï¸', 'ðŸ—„ï¸', 'ðŸ“‹', 'ðŸ“', 'ðŸ“‚', 'ðŸ—‚ï¸', 'ðŸ—žï¸', 'ðŸ“°', 'ðŸ““', 'ðŸ“”', 'ðŸ“’', 'ðŸ“•', 'ðŸ“—', 'ðŸ“˜', 'ðŸ“™', 'ðŸ“š', 'ðŸ“–', 'ðŸ”–', 'ðŸ§·', 'ðŸ”—', 'ðŸ“Ž', 'ðŸ–‡ï¸', 'ðŸ“', 'ðŸ“', 'ðŸ§®', 'ðŸ“Œ', 'ðŸ“', 'âœ‚ï¸', 'ðŸ–Šï¸', 'ðŸ–‹ï¸', 'âœ’ï¸', 'ðŸ–Œï¸', 'ðŸ–ï¸', 'ðŸ“', 'âœï¸', 'ðŸ”', 'ðŸ”Ž', 'ðŸ”', 'ðŸ”', 'ðŸ”’', 'ðŸ”“'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Symbols */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Symbols</Text>
              <View style={styles.emojiGrid}>
                {['â¤ï¸', 'ðŸ§¡', 'ðŸ’›', 'ðŸ’š', 'ðŸ’™', 'ðŸ’œ', 'ðŸ–¤', 'ðŸ¤', 'ðŸ¤Ž', 'ðŸ’”', 'â£ï¸', 'ðŸ’•', 'ðŸ’ž', 'ðŸ’“', 'ðŸ’—', 'ðŸ’–', 'ðŸ’˜', 'ðŸ’', 'ðŸ’Ÿ', 'â˜®ï¸', 'âœï¸', 'â˜ªï¸', 'ðŸ•‰ï¸', 'â˜¸ï¸', 'âœ¡ï¸', 'ðŸ”¯', 'ðŸ•Ž', 'â˜¯ï¸', 'â˜¦ï¸', 'ðŸ›', 'â›Ž', 'â™ˆ', 'â™‰', 'â™Š', 'â™‹', 'â™Œ', 'â™', 'â™Ž', 'â™', 'â™', 'â™‘', 'â™’', 'â™“', 'ðŸ†”', 'âš›ï¸', 'ðŸ‰‘', 'â˜¢ï¸', 'â˜£ï¸', 'ðŸ“´', 'ðŸ“³', 'ðŸˆ¶', 'ðŸˆš', 'ðŸˆ¸', 'ðŸˆº', 'ðŸˆ·ï¸', 'âœ´ï¸', 'ðŸ†š', 'ðŸ’®', 'ðŸ‰', 'ãŠ™ï¸', 'ãŠ—ï¸', 'ðŸˆ´', 'ðŸˆµ', 'ðŸˆ¹', 'ðŸˆ²', 'ðŸ…°ï¸', 'ðŸ…±ï¸', 'ðŸ†Ž', 'ðŸ†‘', 'ðŸ…¾ï¸', 'ðŸ†˜', 'âŒ', 'â­•', 'ðŸ›‘', 'â›”', 'ðŸ“›', 'ðŸš«', 'ðŸ’¯', 'ðŸ’¢', 'â™¨ï¸', 'ðŸš·', 'ðŸš¯', 'ðŸš³', 'ðŸš±', 'ðŸ”ž', 'ðŸ“µ', 'ðŸš­', 'â—', 'â•', 'â“', 'â”', 'â€¼ï¸', 'â‰ï¸', 'ðŸ”…', 'ðŸ”†', 'ã€½ï¸', 'âš ï¸', 'ðŸš¸', 'ðŸ”±', 'âšœï¸', 'ðŸ”°', 'â™»ï¸', 'âœ…', 'ðŸˆ¯', 'ðŸ’¹', 'â‡ï¸', 'âœ³ï¸', 'âŽ', 'ðŸŒ', 'ðŸ’ ', 'â“‚ï¸', 'ðŸŒ€', 'ðŸ’¤', 'ðŸ§', 'ðŸš¾', 'â™¿', 'ðŸ…¿ï¸', 'ðŸ›—', 'ðŸˆ³', 'ðŸˆ‚ï¸', 'ðŸ›‚', 'ðŸ›ƒ', 'ðŸ›„', 'ðŸ›…', 'ðŸš¹', 'ðŸšº', 'ðŸš¼', 'âš§ï¸', 'ðŸš»', 'ðŸš®', 'ðŸŽ¦', 'ðŸ“¶', 'ðŸˆ', 'ðŸ”£', 'â„¹ï¸', 'ðŸ”¤', 'ðŸ”¡', 'ðŸ” ', 'ðŸ†–', 'ðŸ†—', 'ðŸ†™', 'ðŸ†’', 'ðŸ†•', 'ðŸ†“', '0ï¸âƒ£', '1ï¸âƒ£', '2ï¸âƒ£', '3ï¸âƒ£', '4ï¸âƒ£', '5ï¸âƒ£', '6ï¸âƒ£', '7ï¸âƒ£', '8ï¸âƒ£', '9ï¸âƒ£', 'ðŸ”Ÿ', 'ðŸ”¢', '#ï¸âƒ£', '*ï¸âƒ£', 'âï¸', 'â–¶ï¸', 'â¸ï¸', 'â¯ï¸', 'â¹ï¸', 'âºï¸', 'â­ï¸', 'â®ï¸', 'â©', 'âª', 'â«', 'â¬', 'â—€ï¸', 'ðŸ”¼', 'ðŸ”½', 'âž¡ï¸', 'â¬…ï¸', 'â¬†ï¸', 'â¬‡ï¸', 'â†—ï¸', 'â†˜ï¸', 'â†™ï¸', 'â†–ï¸', 'â†•ï¸', 'â†”ï¸', 'â†ªï¸', 'â†©ï¸', 'â¤´ï¸', 'â¤µï¸', 'ðŸ”€', 'ðŸ”', 'ðŸ”‚', 'ðŸ”„', 'ðŸ”ƒ', 'ðŸŽµ', 'ðŸŽ¶', 'âž•', 'âž–', 'âž—', 'âœ–ï¸', 'ðŸŸ°', 'â™¾ï¸', 'ðŸ’²', 'ðŸ’±', 'â„¢ï¸', 'Â©ï¸', 'Â®ï¸', 'ðŸ‘ï¸â€ðŸ—¨ï¸', 'ðŸ”š', 'ðŸ”™', 'ðŸ”›', 'ðŸ”', 'ðŸ”œ', 'ã€°ï¸', 'âž°', 'âž¿', 'âœ”ï¸', 'â˜‘ï¸', 'ðŸ”˜', 'ðŸ”´', 'ðŸŸ ', 'ðŸŸ¡', 'ðŸŸ¢', 'ðŸ”µ', 'ðŸŸ£', 'âš«', 'âšª', 'ðŸŸ¤', 'ðŸ”º', 'ðŸ”»', 'ðŸ”¸', 'ðŸ”¹', 'ðŸ”¶', 'ðŸ”·', 'ðŸ”³', 'ðŸ”²', 'â–ªï¸', 'â–«ï¸', 'â—¾', 'â—½', 'â—¼ï¸', 'â—»ï¸', 'ðŸŸ¥', 'ðŸŸ§', 'ðŸŸ¨', 'ðŸŸ©', 'ðŸŸ¦', 'ðŸŸª', 'â¬›', 'â¬œ', 'ðŸŸ«', 'ðŸ”ˆ', 'ðŸ”‡', 'ðŸ”‰', 'ðŸ”Š', 'ðŸ””', 'ðŸ”•', 'ðŸ“£', 'ðŸ“¢', 'ðŸ’¬', 'ðŸ’­', 'ðŸ—¯ï¸', 'â™ ï¸', 'â™£ï¸', 'â™¥ï¸', 'â™¦ï¸', 'ðŸƒ', 'ðŸŽ´', 'ðŸ€„', 'ðŸ•', 'ðŸ•‘', 'ðŸ•’', 'ðŸ•“', 'ðŸ•”', 'ðŸ••', 'ðŸ•–', 'ðŸ•—', 'ðŸ•˜', 'ðŸ•™', 'ðŸ•š', 'ðŸ•›', 'ðŸ•œ', 'ðŸ•', 'ðŸ•ž', 'ðŸ•Ÿ', 'ðŸ• ', 'ðŸ•¡', 'ðŸ•¢', 'ðŸ•£', 'ðŸ•¤', 'ðŸ•¥', 'ðŸ•¦', 'ðŸ•§'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Flags */}
              <Text style={[styles.emojiCategoryTitle, { color: theme.textSecondary }]}>Flags</Text>
              <View style={styles.emojiGrid}>
                {['ðŸ³ï¸', 'ðŸ´', 'ðŸ´â€â˜ ï¸', 'ðŸ', 'ðŸš©', 'ðŸŽŒ', 'ðŸ³ï¸â€ðŸŒˆ', 'ðŸ³ï¸â€âš§ï¸', 'ðŸ‡¿ðŸ‡²', 'ðŸ‡¿ðŸ‡¼', 'ðŸ‡ºðŸ‡¸', 'ðŸ‡¬ðŸ‡§', 'ðŸ‡¨ðŸ‡¦', 'ðŸ‡¦ðŸ‡º', 'ðŸ‡³ðŸ‡¿', 'ðŸ‡®ðŸ‡ª', 'ðŸ‡«ðŸ‡·', 'ðŸ‡©ðŸ‡ª', 'ðŸ‡®ðŸ‡¹', 'ðŸ‡ªðŸ‡¸', 'ðŸ‡µðŸ‡¹', 'ðŸ‡³ðŸ‡±', 'ðŸ‡§ðŸ‡ª', 'ðŸ‡¨ðŸ‡­', 'ðŸ‡¦ðŸ‡¹', 'ðŸ‡¸ðŸ‡ª', 'ðŸ‡³ðŸ‡´', 'ðŸ‡©ðŸ‡°', 'ðŸ‡«ðŸ‡®', 'ðŸ‡µðŸ‡±', 'ðŸ‡·ðŸ‡º', 'ðŸ‡ºðŸ‡¦', 'ðŸ‡¨ðŸ‡¿', 'ðŸ‡¬ðŸ‡·', 'ðŸ‡¹ðŸ‡·', 'ðŸ‡®ðŸ‡±', 'ðŸ‡¸ðŸ‡¦', 'ðŸ‡¦ðŸ‡ª', 'ðŸ‡®ðŸ‡³', 'ðŸ‡µðŸ‡°', 'ðŸ‡§ðŸ‡©', 'ðŸ‡¨ðŸ‡³', 'ðŸ‡¯ðŸ‡µ', 'ðŸ‡°ðŸ‡·', 'ðŸ‡¹ðŸ‡­', 'ðŸ‡»ðŸ‡³', 'ðŸ‡®ðŸ‡©', 'ðŸ‡²ðŸ‡¾', 'ðŸ‡¸ðŸ‡¬', 'ðŸ‡µðŸ‡­', 'ðŸ‡§ðŸ‡·', 'ðŸ‡¦ðŸ‡·', 'ðŸ‡²ðŸ‡½', 'ðŸ‡¨ðŸ‡´', 'ðŸ‡¨ðŸ‡±', 'ðŸ‡µðŸ‡ª', 'ðŸ‡»ðŸ‡ª', 'ðŸ‡ªðŸ‡¬', 'ðŸ‡¿ðŸ‡¦', 'ðŸ‡³ðŸ‡¬', 'ðŸ‡°ðŸ‡ª', 'ðŸ‡¬ðŸ‡­', 'ðŸ‡ªðŸ‡¹', 'ðŸ‡¹ðŸ‡¿', 'ðŸ‡ºðŸ‡¬', 'ðŸ‡²ðŸ‡¦', 'ðŸ‡©ðŸ‡¿', 'ðŸ‡¹ðŸ‡³'].map((emoji, index) => (
                  <TouchableOpacity key={index} style={styles.emojiGridItem} onPress={() => setInputText(prev => prev + emoji)}>
                    <Text style={styles.emojiText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  backButton: {
    marginRight: spacing.md,
  },
  headerUserInfo: {
    flex: 1,
  },
  headerUserName: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: spacing.sm,
  },
  headerAvatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerUserStatus: {
    fontSize: typography.xs,
    marginTop: 2,
  },
  headerCallButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  callButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 12,
    marginHorizontal: spacing.md,
  },
  headerImage: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: spacing.md,
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
  },
  headerPrice: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  messagesList: {
    padding: spacing.md,
  },
  messageContainer: {
    marginBottom: spacing.md,
    maxWidth: '80%',
  },
  myMessageContainer: {
    alignSelf: 'flex-end',
  },
  theirMessageContainer: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    borderRadius: 16,
    padding: spacing.md,
  },
  myMessageBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  theirMessageBubble: {
    borderBottomLeftRadius: 4,
  },
  messageImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginBottom: spacing.sm,
  },
  messageText: {
    fontSize: typography.base,
    lineHeight: 20,
  },
  myMessageText: {
    color: colors.white,
  },
  messageTime: {
    fontSize: typography.xs,
    marginTop: spacing.xs,
  },
  myMessageTime: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  messageTimeOutside: {
    fontSize: typography.xs,
  },
  myMessageTimeOutside: {
    textAlign: 'right',
  },
  theirMessageTimeOutside: {
    textAlign: 'left',
  },
  messageStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
    gap: 4,
  },
  myMessageStatusRow: {
    justifyContent: 'flex-end',
  },
  theirMessageStatusRow: {
    justifyContent: 'flex-start',
  },
  messageStatusContainer: {
    marginLeft: 4,
  },
  tickContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondTick: {
    marginLeft: -8,
  },
  seenText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 25,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    minHeight: 50,
  },
  emojiButton: {
    padding: spacing.sm,
    justifyContent: 'center',
  },
  attachButton: {
    padding: spacing.sm,
    justifyContent: 'center',
    transform: [{ rotate: '45deg' }],
  },
  cameraButton: {
    padding: spacing.sm,
    justifyContent: 'center',
  },
  imageButton: {
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    maxHeight: 100,
    fontSize: typography.base,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: colors.backgroundGray,
  },
  micButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingDeleteBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingInputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 25,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 50,
    gap: spacing.sm,
  },
  recordingDuration: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    minWidth: 45,
  },
  recordingWaveContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  recordingWave: {
    width: 3,
    height: 12,
    borderRadius: 2,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.error,
  },
  voiceButton: {
    padding: spacing.sm,
    marginLeft: spacing.sm,
  },
  attachmentMenuOverlay: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  attachmentMenuContainer: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  attachmentMenuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  attachmentMenuItem: {
    alignItems: 'center',
    width: '30%',
    marginBottom: spacing.lg,
  },
  attachmentMenuIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  attachmentMenuLabel: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  emojiPickerContainer: {
    height: 280,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  emojiCategoryTabs: {
    maxHeight: 44,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  emojiCategoryTab: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiScrollContainer: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  emojiCategoryTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emojiGridItem: {
    width: '12.5%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  emojiItem: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  emojiText: {
    fontSize: 24,
  },
  recordingOverlay: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  recordingFullContainer: {
    flex: 1,
  },
  recordingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  recordingTimer: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    minWidth: 50,
  },
  recordingIndicatorCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recordingBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  recordingDeleteButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingPauseButton: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingSendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingIndicator: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
  },
  recordingText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  stopButton: {
    padding: spacing.xs,
  },
  voiceNotePlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  voiceNoteText: {
    marginLeft: spacing.sm,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  voiceNoteContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: 20,
    minWidth: 220,
  },
  voicePlayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceNoteSliderContainer: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  voiceNoteProgressBar: {
    height: 30,
    justifyContent: 'center',
  },
  voiceNoteProgressTrack: {
    height: 4,
    borderRadius: 2,
    width: '100%',
  },
  voiceNoteProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  voiceNoteTimes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -4,
  },
  voiceNoteTime: {
    fontSize: 11,
  },
  voiceNoteAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  voiceNoteAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateSellerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    gap: spacing.md,
  },
  rateSellerTextContainer: {
    flex: 1,
  },
  rateSellerTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  rateSellerSubtitle: {
    fontSize: typography.sm,
  },
  imageViewerModal: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerCloseButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 10,
  },
  fullScreenImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.8,
  },
});
