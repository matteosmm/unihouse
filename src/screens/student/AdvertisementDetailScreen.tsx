import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  Linking,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Video, ResizeMode } from 'expo-av';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChatKeyboard } from '../../hooks/useChatKeyboard';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { colors, typography, spacing, gradients } from '../../theme';
import {
  getAdvertisementStats as fetchAdvertisementStats,
  getComments as fetchAdvertisementComments,
  addComment as addAdvertisementComment,
  deleteComment as deleteAdvertisementComment,
  incrementViews as incrementAdvertisementViews,
  getHomeAdStats,
  getHomeAdComments,
  addHomeAdComment,
  deleteHomeAdComment,
  incrementHomeAdViews,
  incrementHomeAdShares,
  shareAdvertisement,
  likeAd,
  unlikeAd,
  isAdLiked,
} from '../../services/advertisementSocialService';

interface Comment {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  comment: string;
  created_at: string;
  replies_count: number;
}

interface AdvertisementStatsState {
  likes_count: number;
  comments_count: number;
  shares_count: number;
  views_count?: number;
  is_liked: boolean;
}

export const AdvertisementDetailScreen = ({ route, navigation }: any) => {
  const { advertisement } = route.params;
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const {
    behavior: kbBehavior,
    keyboardVerticalOffset: kbOffset,
    keyboardOffset,
    inputBottomPadding,
  } = useChatKeyboard();

  const [stats, setStats] = useState<AdvertisementStatsState>({
    likes_count: 0,
    comments_count: 0,
    shares_count: 0,
    views_count: 0,
    is_liked: false,
  });
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const scrollViewRef = useRef<any>(null);
  const commentInputRef = useRef<any>(null);

  const ownerId = advertisement.owner_id || advertisement.user_id;
  const isOwner = user?.id && ownerId && user.id === ownerId;

  const isStudentAdvertisement = useMemo(() => {
    if (!advertisement) return false;
    return Boolean(advertisement.application_id || advertisement.images);
  }, [advertisement]);

  const adType = useMemo(() => (isStudentAdvertisement ? 'student' : 'home'), [isStudentAdvertisement]);

  const hydrateSocialState = useCallback(
    (likes: number, commentsCount: number, sharesCount: number, views?: number, liked?: boolean) => {
      setStats((prev) => ({
        likes_count: likes,
        comments_count: commentsCount,
        shares_count: sharesCount,
        views_count: views ?? prev.views_count,
        is_liked: liked ?? prev.is_liked,
      }));
    },
    []
  );

  const fetchAdvertisementData = useCallback(async () => {
    try {
      setLoading(true);

      if (isStudentAdvertisement) {
        const [statsData, liked, commentsData] = await Promise.all([
          fetchAdvertisementStats(advertisement.id),
          user?.id ? isAdLiked(advertisement.id, user.id, 'student') : Promise.resolve(false),
          fetchAdvertisementComments(advertisement.id),
        ]);

        hydrateSocialState(
          statsData?.likes_count ?? 0,
          statsData?.comments_count ?? 0,
          statsData?.shares_count ?? 0,
          statsData?.views_count ?? 0,
          liked
        );

        const mappedComments = (commentsData || []).map((comment) => ({
          id: comment.id,
          user_id: comment.user_id,
          user_name: comment.user?.full_name || 'Student',
          user_avatar: comment.user?.avatar_url || null,
          comment: comment.comment,
          created_at: comment.created_at,
          replies_count: 0,
        }));

        setComments(mappedComments);

        await incrementAdvertisementViews(advertisement.id);
      } else {
        const [statsData, commentsData] = await Promise.all([
          getHomeAdStats(advertisement.id),
          getHomeAdComments(advertisement.id),
        ]);

        const liked = user?.id ? await isAdLiked(advertisement.id, user.id, 'home') : false;

        if (statsData) {
          hydrateSocialState(
            statsData.likes_count ?? 0,
            statsData.comments_count ?? 0,
            statsData.shares_count ?? 0,
            statsData.views_count ?? 0,
            liked ?? statsData.is_liked
          );
        }

        const mappedComments = (commentsData || []).map((comment) => ({
          id: comment.id,
          user_id: comment.user_id,
          user_name: comment.user_name || 'User',
          user_avatar: comment.user_avatar || null,
          comment: comment.comment,
          created_at: comment.created_at,
          replies_count: comment.replies_count ?? 0,
        }));

        setComments(mappedComments);

        await incrementHomeAdViews(advertisement.id);
      }
    } catch (error) {
      console.error('Error fetching advertisement data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [advertisement.id, isStudentAdvertisement, user?.id]);

  useEffect(() => {
    fetchAdvertisementData();
  }, [fetchAdvertisementData]);

  useEffect(() => {
    if (!isStudentAdvertisement) {
      return;
    }

    const channel = supabase
      .channel(`student-ad-social-${advertisement.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'advertisement_likes',
          filter: `advertisement_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'advertisement_comments',
          filter: `advertisement_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'advertisement_shares',
          filter: `advertisement_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      );

    void channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [advertisement.id, fetchAdvertisementData, isStudentAdvertisement]);

  useEffect(() => {
    if (isStudentAdvertisement) {
      return;
    }

    const channel = supabase
      .channel(`home-ad-social-${advertisement.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'home_ad_likes',
          filter: `home_ad_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'home_ad_comments',
          filter: `home_ad_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'home_ad_shares',
          filter: `home_ad_id=eq.${advertisement.id}`,
        },
        () => fetchAdvertisementData()
      );

    void channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [advertisement.id, fetchAdvertisementData, isStudentAdvertisement]);

  const handleCommentButtonPress = () => {
    commentInputRef.current?.focus();
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleLike = async () => {
    try {
      if (!user?.id) {
        Alert.alert('Sign In Required', 'Please sign in to like this advertisement.');
        return;
      }

      const alreadyLiked = stats.is_liked;
      const applied = await (alreadyLiked
        ? unlikeAd(advertisement.id, user.id, adType)
        : likeAd(advertisement.id, user.id, adType));

      if (!applied) {
        Alert.alert('Error', 'Failed to update like status');
        return;
      }

      hydrateSocialState(
        Math.max((stats.likes_count ?? 0) + (alreadyLiked ? -1 : 1), 0),
        stats.comments_count,
        stats.shares_count,
        stats.views_count,
        !alreadyLiked
      );
    } catch (error) {
      console.error('Error toggling like:', error);
      Alert.alert('Error', 'Failed to update like status');
    }
  };

  const handleComment = async () => {
    if (!newComment.trim()) {
      Alert.alert('Error', 'Please enter a comment');
      return;
    }

    setSubmittingComment(true);
    try {
      if (!user?.id) {
        Alert.alert('Sign In Required', 'Please sign in to comment.');
        return;
      }

      if (isStudentAdvertisement) {
        const createdComment = await addAdvertisementComment(
          advertisement.id,
          user.id,
          newComment.trim()
        );

        if (!createdComment) {
          throw new Error('Unable to create comment');
        }

        const mappedComment: Comment = {
          id: createdComment.id,
          user_id: createdComment.user_id,
          user_name: createdComment.user?.full_name || 'Student',
          user_avatar: createdComment.user?.avatar_url || null,
          comment: createdComment.comment,
          created_at: createdComment.created_at,
          replies_count: 0,
        };

        setComments((previous) => [mappedComment, ...previous]);
        setStats((previous) =>
          previous
            ? { ...previous, comments_count: previous.comments_count + 1 }
            : previous
        );
      } else {
        const newCommentId = await addHomeAdComment(
          advertisement.id,
          user.id,
          newComment.trim()
        );

        if (!newCommentId) {
          throw new Error('Unable to create comment');
        }

        await fetchAdvertisementData();
      }

      setNewComment('');
    } catch (error) {
      console.error('Error posting comment:', error);
      Alert.alert('Error', 'Failed to post comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = async () => {
    try {
      if (!user?.id) {
        Alert.alert('Sign In Required', 'Please sign in to share this advertisement.');
        return;
      }

      let shareCompleted = false;

      if (isStudentAdvertisement) {
        const shared = await shareAdvertisement(
          advertisement.id,
          user.id,
          advertisement.title,
          advertisement.description || ''
        );

        shareCompleted = shared;
      } else {
        const result = await Share.share({
          title: advertisement.title,
          message: `${advertisement.title}\n\n${advertisement.description || ''}$${advertisement.link_url ? `\n\n${advertisement.link_url}` : ''}`.replace('\n\n$', '\n\n'),
        });

        if (result.action === Share.sharedAction) {
          shareCompleted = true;
          await incrementHomeAdShares(advertisement.id, user.id);
        }
      }

      if (!shareCompleted) {
        return;
      }

      setStats((previous) =>
        previous
          ? { ...previous, shares_count: previous.shares_count + 1 }
          : previous
      );

      if (advertisement.link_url) {
        Alert.alert(
          'Share Advertisement',
          'Open link in browser?',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open', onPress: () => Linking.openURL(advertisement.link_url!) },
          ]
        );
      } else {
        Alert.alert('Shared!', 'Advertisement shared successfully');
      }
    } catch (error) {
      console.error('Error sharing:', error);
      Alert.alert('Error', 'Failed to share this advertisement.');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    Alert.alert(
      'Delete Comment',
      'Are you sure you want to delete this comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              if (!user?.id) return;

              if (isStudentAdvertisement) {
                const success = await deleteAdvertisementComment(commentId, user.id);
                if (!success) throw new Error('Failed to delete comment');

                setComments((prev) => prev.filter((comment) => comment.id !== commentId));
                setStats((previous) =>
                  previous
                    ? {
                        ...previous,
                        comments_count: Math.max(previous.comments_count - 1, 0),
                      }
                    : previous
                );
              } else {
                const success = await deleteHomeAdComment(commentId, user.id);
                if (!success) throw new Error('Failed to delete comment');

                await fetchAdvertisementData();
              }
            } catch (error) {
              console.error('Error deleting comment:', error);
              Alert.alert('Error', 'Failed to delete comment');
            }
          },
        },
      ]
    );
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    return date.toLocaleDateString();
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchAdvertisementData();
  };

  const handleInbox = useCallback(async () => {
    try {
      if (!user?.id) {
        Alert.alert('Sign In Required', 'Please sign in to message this advertiser.');
        return;
      }

      const ownerId = advertisement.owner_id || advertisement.user_id;
      if (!ownerId) {
        Alert.alert('Unavailable', "We're unable to contact this advertiser right now.");
        return;
      }

      if (ownerId === user.id) {
        Alert.alert('Heads up', 'This advert belongs to you.');
        return;
      }

      const { data: existingChat, error: fetchError } = await supabase
        .from('chats')
        .select('id')
        .contains('participants', [user.id, ownerId])
        .maybeSingle();

      if (fetchError && fetchError.code !== 'PGRST116') {
        throw fetchError;
      }

      if (existingChat?.id) {
        navigation.navigate('Chat', { chatId: existingChat.id });
        return;
      }

      const { data: newChat, error: createError } = await supabase
        .from('chats')
        .insert({
          participants: [user.id, ownerId],
          metadata: {
            type: 'advertisement',
            advertisement_id: advertisement.id,
            advertisement_title: advertisement.title,
          },
        })
        .select('id')
        .single();

      if (createError) throw createError;

      navigation.navigate('Chat', { chatId: newChat.id });
    } catch (error) {
      console.error('Error starting inbox chat', error);
      Alert.alert('Error', 'Unable to open chat. Please try again later.');
    }
  }, [advertisement.id, advertisement.owner_id, advertisement.title, advertisement.user_id, navigation, user?.id]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: keyboardOffset }]}
      behavior={kbBehavior}
      keyboardVerticalOffset={kbOffset}
    >
      <StatusBar style="light" />
      
      {/* Header */}
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Advertisement</Text>
          <TouchableOpacity onPress={handleShare}>
            <Ionicons name="share-social" size={24} color={colors.white} />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        ref={scrollViewRef}
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Media */}
        <View style={styles.mediaContainer}>
          {advertisement.media_type === 'video' ? (
            <Video
              source={{ uri: advertisement.media_url }}
              style={styles.media}
              useNativeControls
              resizeMode={ResizeMode.COVER}
              shouldPlay={false}
            />
          ) : (
            <Image
              source={{ uri: advertisement.media_url }}
              style={styles.media}
              resizeMode="cover"
            />
          )}
        </View>

        {/* Title and Description */}
        <View style={styles.infoSection}>
          <Text style={styles.title}>{advertisement.title}</Text>
          {isOwner && (
            <Text style={styles.ownerBadge}>This is your advert</Text>
          )}
          {advertisement.description && (
            <Text style={styles.description}>{advertisement.description}</Text>
          )}
          
          {advertisement.link_url && (
            <TouchableOpacity
              style={styles.linkButton}
              onPress={() => Linking.openURL(advertisement.link_url)}
            >
              <Ionicons name="link" size={20} color={colors.primary} />
              <Text style={styles.linkText}>Visit Website</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.primary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Stats and Actions */}
        <View style={styles.actionsContainer}>
          <View style={styles.statsRow}>
            <Text style={styles.statsText}>
              {stats.likes_count} {stats.likes_count === 1 ? 'like' : 'likes'}
            </Text>
            <Text style={styles.statsText}>
              {stats.comments_count} {stats.comments_count === 1 ? 'comment' : 'comments'}
            </Text>
            <Text style={styles.statsText}>
              {stats.shares_count} {stats.shares_count === 1 ? 'share' : 'shares'}
            </Text>
          </View>

          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[styles.actionButton, stats.is_liked && styles.actionButtonActive]}
              onPress={handleLike}
            >
              <Ionicons
                name={stats.is_liked ? 'heart' : 'heart-outline'}
                size={24}
                color={stats.is_liked ? colors.error : colors.darkGray}
              />
              <Text
                style={[
                  styles.actionButtonText,
                  stats.is_liked && styles.actionButtonTextActive,
                ]}
              >
                Like
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleCommentButtonPress}>
              <Ionicons name="chatbubble-outline" size={24} color={colors.darkGray} />
              <Text style={styles.actionButtonText}>Comment</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
              <Ionicons name="share-outline" size={24} color={colors.darkGray} />
              <Text style={styles.actionButtonText}>Share</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={handleInbox}>
              <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.darkGray} />
              <Text style={styles.actionButtonText}>Inbox me</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Comments Section */}
        <View style={styles.commentsSection}>
          <Text style={styles.sectionTitle}>
            Comments ({stats.comments_count})
          </Text>

          {comments.length === 0 ? (
            <View style={styles.emptyComments}>
              <Ionicons name="chatbubbles-outline" size={48} color={colors.lightGray} />
              <Text style={styles.emptyText}>No comments yet</Text>
              <Text style={styles.emptySubtext}>Be the first to comment!</Text>
            </View>
          ) : (
            comments.map((comment) => (
              <View key={comment.id} style={styles.commentCard}>
                <View style={styles.commentHeader}>
                  <View style={styles.commentAvatar}>
                    {comment.user_avatar ? (
                      <Image
                        source={{ uri: comment.user_avatar }}
                        style={styles.avatarImage}
                      />
                    ) : (
                      <Ionicons name="person" size={20} color={colors.primary} />
                    )}
                  </View>
                  <View style={styles.commentInfo}>
                    <Text style={styles.commentUserName}>{comment.user_name}</Text>
                    <Text style={styles.commentTime}>
                      {formatTimeAgo(comment.created_at)}
                    </Text>
                  </View>
                  {comment.user_id === user?.id && (
                    <TouchableOpacity
                      onPress={() => handleDeleteComment(comment.id)}
                      style={styles.deleteButton}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={styles.commentText}>{comment.comment}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Comment Input */}
      <View
        style={[
          styles.commentInputContainer,
          // The gesture-bar inset is only reserved while the keyboard is DOWN.
          // Keeping it while the keyboard is up left a strip of empty space
          // between the keyboard and the comment box.
          { paddingBottom: Math.max(inputBottomPadding, spacing.md) },
        ]}
      >
        <View style={styles.commentInputWrapper}>
          <TextInput
            ref={commentInputRef}
            style={styles.commentInput}
            placeholder="Write a comment..."
            placeholderTextColor={colors.gray}
            value={newComment}
            onChangeText={setNewComment}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[
              styles.sendButton,
              (!newComment.trim() || submittingComment) && styles.sendButtonDisabled,
            ]}
            onPress={handleComment}
            disabled={!newComment.trim() || submittingComment}
          >
            {submittingComment ? (
              <Ionicons name="hourglass-outline" size={24} color={colors.white} />
            ) : (
              <Ionicons name="send" size={24} color={colors.white} />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    paddingTop: 50,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  content: {
    flex: 1,
  },
  mediaContainer: {
    width: '100%',
    height: 300,
    backgroundColor: colors.black,
  },
  media: {
    width: '100%',
    height: '100%',
  },
  infoSection: {
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  title: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  ownerBadge: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.success,
    marginBottom: spacing.sm,
  },
  description: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 24,
    marginBottom: spacing.md,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundGray,
    padding: spacing.md,
    borderRadius: 12,
    gap: spacing.sm,
  },
  linkText: {
    flex: 1,
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  actionsContainer: {
    padding: spacing.lg,
    borderBottomWidth: 8,
    borderBottomColor: colors.backgroundGray,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginBottom: spacing.md,
  },
  statsText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    fontWeight: typography.semibold,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
  },
  actionButtonActive: {
    backgroundColor: colors.backgroundGray,
  },
  actionButtonText: {
    fontSize: typography.base,
    color: colors.darkGray,
    fontWeight: typography.semibold,
  },
  actionButtonTextActive: {
    color: colors.error,
  },
  commentsSection: {
    padding: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  emptyComments: {
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.gray,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontSize: typography.sm,
    color: colors.lightGray,
    marginTop: spacing.xs,
  },
  commentCard: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  commentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  commentInfo: {
    flex: 1,
  },
  commentUserName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  commentTime: {
    fontSize: typography.xs,
    color: colors.gray,
    marginTop: 2,
  },
  deleteButton: {
    padding: spacing.xs,
  },
  commentText: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
  },
  commentInputContainer: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  commentInputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  commentInput: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
    color: colors.black,
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: colors.lightGray,
  },
});
