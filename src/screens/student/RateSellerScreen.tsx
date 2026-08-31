import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { StarRating } from '../../components/StarRating';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { sendPushNotification, shouldAppSendPush } from '../../services/pushNotificationService';
import { colors, typography, spacing, gradients } from '../../theme';

export const RateSellerScreen = ({ route, navigation }: any) => {
  const { sellerId, sellerName, marketplaceItemId, bookingId } = route.params;
  const { user } = useAuth();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      Alert.alert('Error', 'Please select a rating');
      return;
    }

    setLoading(true);

    try {
      // Check if user already rated this seller for this transaction
      let query = supabase
        .from('seller_ratings')
        .select('id')
        .eq('seller_id', sellerId)
        .eq('buyer_id', user?.id);

      if (marketplaceItemId) {
        query = query.eq('marketplace_item_id', marketplaceItemId);
      }

      const { data: existingRating } = await query.maybeSingle();

      if (existingRating) {
        Alert.alert('Error', 'You have already rated this seller for this transaction');
        setLoading(false);
        return;
      }

      // Create rating
      const { error: ratingError } = await supabase
        .from('seller_ratings')
        .insert({
          seller_id: sellerId,
          buyer_id: user?.id,
          marketplace_item_id: marketplaceItemId || null,
          rating,
          comment: comment.trim() || null,
        });

      if (ratingError) throw ratingError;

      // Create notification for seller
      const ratingMessage = `${user?.full_name} rated you ${rating} star${rating > 1 ? 's' : ''}`;

      await supabase.from('notifications').insert({
        user_id: sellerId,
        type: 'review',
        title: 'New Rating Received',
        message: ratingMessage,
        data: { rating, buyer_id: user?.id },
      });

      if (await shouldAppSendPush()) {
        await sendPushNotification(sellerId, 'New Rating Received', ratingMessage, {
          type: 'review',
          rating,
          buyer_id: user?.id,
        });
      }

      Alert.alert('Success', 'Thank you for rating the seller!', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error: any) {
      console.error('Error submitting rating:', error);
      Alert.alert('Error', error.message || 'Failed to submit rating');
    } finally {
      setLoading(false);
    }
  };

  const getRatingText = (rating: number) => {
    switch (rating) {
      case 1:
        return 'Poor';
      case 2:
        return 'Fair';
      case 3:
        return 'Good';
      case 4:
        return 'Very Good';
      case 5:
        return 'Excellent';
      default:
        return 'Select Rating';
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Rate Seller</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.sellerCard}>
          <View style={styles.sellerIcon}>
            <Ionicons name="person" size={40} color={colors.primary} />
          </View>
          <Text style={styles.sellerName}>{sellerName}</Text>
          <Text style={styles.sellerSubtext}>How was your experience?</Text>
        </View>

        <View style={styles.ratingSection}>
          <Text style={styles.sectionTitle}>Your Rating</Text>
          <View style={styles.ratingContainer}>
            <StarRating rating={rating} onRatingChange={setRating} size={40} />
          </View>
          <Text style={styles.ratingText}>{getRatingText(rating)}</Text>
        </View>

        <View style={styles.commentSection}>
          <Text style={styles.sectionTitle}>Additional Comments (Optional)</Text>
          <Input
            placeholder="Share your experience with this seller..."
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={6}
            style={styles.textArea}
          />
        </View>

        <View style={styles.guidelinesCard}>
          <Ionicons name="information-circle" size={24} color={colors.info} />
          <View style={styles.guidelinesContent}>
            <Text style={styles.guidelinesTitle}>Rating Guidelines</Text>
            <Text style={styles.guidelinesText}>
              • Be honest and fair{'\n'}
              • Focus on your transaction experience{'\n'}
              • Avoid offensive language{'\n'}
              • Ratings help build trust in our community
            </Text>
          </View>
        </View>

        <Button
          title="Submit Rating"
          onPress={handleSubmit}
          loading={loading}
          disabled={rating === 0}
          style={styles.submitButton}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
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
    padding: spacing.lg,
  },
  sellerCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sellerIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  sellerName: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  sellerSubtext: {
    fontSize: typography.base,
    color: colors.gray,
  },
  ratingSection: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  ratingContainer: {
    marginVertical: spacing.md,
  },
  ratingText: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.primary,
    marginTop: spacing.sm,
  },
  commentSection: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
  },
  guidelinesCard: {
    flexDirection: 'row',
    backgroundColor: colors.info + '10',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  guidelinesContent: {
    flex: 1,
  },
  guidelinesTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.info,
    marginBottom: spacing.xs,
  },
  guidelinesText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 20,
  },
  submitButton: {
    marginBottom: spacing.xl,
  },
});
