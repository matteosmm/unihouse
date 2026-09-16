import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Dimensions,
  Alert,
  Modal,
  FlatList,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { initiatePhoneCall, initiateWhatsAppCall } from '../../services/callService';
import { Listing, User } from '../../types';
import { colors, typography, spacing, gradients } from '../../theme';
import { Button } from '../../components/Button';
import { RemoteImage } from '../../components/RemoteImage';
import { Input } from '../../components/Input';
import { AdBanner } from '../../components/AdBanner';
import { resolvePaywallForBooking, ResolvedPaywallSettings } from '../../services/agentPaywallService';
import { getReservationForListing, getReservationFee } from '../../services/reservationService';
import { checkChatExists, createChat, getOrCreateChat } from '../../services/chatService';

const { width, height } = Dimensions.get('window');

type TabType = 'overview' | 'gallery' | 'review';

export const ListingDetailScreen = ({ route, navigation }: any) => {
  const { listing } = route.params as { listing: Listing };
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showGallery, setShowGallery] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [paywall, setPaywall] = useState<ResolvedPaywallSettings | null>(null);
  const [agent, setAgent] = useState<User | null>(null);
  // Drives whether contact and calling are unlocked on this screen. The
  // database enforces the same rule, so this only controls presentation.
  const [hasPaidReservation, setHasPaidReservation] = useState(false);
  // Kwacha, because the legacy bookings table stores a plain number. The
  // authority is reservation_settings; 10 is only the value shown before the
  // fetch lands.
  const [reservationFeeKwacha, setReservationFeeKwacha] = useState(10);
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const flatListRef = useRef<any>(null);
  const galleryFlatListRef = useRef<any>(null);

  // Safe images array
  // Empty rather than a remote 'No Image' graphic: RemoteImage draws a local
  // placeholder, so a listing with no photos does not need working internet in
  // order to show that it has no photos.
  const images: string[] =
    listing?.images && listing.images.length > 0 ? listing.images : [''];

  const scrollToImage = (index: number) => {
    const safeIndex = Math.min(index, images.length - 1);
    setCurrentImageIndex(safeIndex);
    flatListRef.current?.scrollToIndex({ index: safeIndex, animated: true });
  };

  const handleCall = (phoneNumber: string) => {
    Linking.openURL(`tel:${phoneNumber}`);
  };

  useEffect(() => {
    const loadAgent = async () => {
      try {
        const { data, error } = await supabase
          .from('users')
          .select('*')
          .eq('id', listing.owner_id)
          .single();

        if (error) return;
        setAgent(data as User);
      } catch (error) {
        console.error('Failed to load agent for listing:', error);
      }
    };

    const loadReservationState = async () => {
      if (!user?.id) return;
      try {
        const reservation = await getReservationForListing(listing.id, user.id);
        setHasPaidReservation(reservation?.status === 'paid');
      } catch {
        // Treat an unknown state as locked — the database decides regardless.
        setHasPaidReservation(false);
      }
    };

    void loadReservationState();

    // Stored in ngwee; this screen's legacy booking row wants kwacha.
    getReservationFee()
      .then((ngwee) => setReservationFeeKwacha(Math.round(ngwee / 100)))
      .catch(() => {});

    loadAgent();
  }, [listing.owner_id]);

  const handleWhatsApp = (phoneNumber: string) => {
    const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
    const message = `Hi, I'm interested in your listing: ${listing.title}`;
    Linking.openURL(`whatsapp://send?phone=${cleanNumber}&text=${encodeURIComponent(message)}`);
  };

  const handleBooking = async () => {
    if (!startDate) {
      Alert.alert('Error', 'Please select the date you will report to the accommodation');
      return;
    }

    // Check if rooms are available
    if (listing.available_rooms <= 0) {
      Alert.alert('Sorry', 'No rooms available for this listing');
      return;
    }

    setLoading(true);
    try {
      const start = new Date(startDate);

      if (Number.isNaN(start.getTime())) {
        Alert.alert('Error', 'Please enter a valid date in the format YYYY-MM-DD');
        setLoading(false);
        return;
      }

      const end = new Date(start);
      end.setMonth(end.getMonth() + 10);

      const formattedEndDate = end.toISOString().split('T')[0];
      const totalPrice = listing.price;

      // Calculate payment deadline (3 days from now)
      const paymentDeadline = new Date();
      paymentDeadline.setDate(paymentDeadline.getDate() + 3);

      // Create booking
      const { data: bookingData, error } = await supabase
        .from('bookings')
        .insert({
          listing_id: listing.id,
          student_id: user?.id,
          start_date: startDate,
          end_date: formattedEndDate,
          total_price: totalPrice,
          notes,
          status: 'pending',
          payment_status: 'unpaid',
          reservation_fee: reservationFeeKwacha,
          payment_deadline: paymentDeadline.toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      // Decrease available rooms count
      const newAvailableRooms = listing.available_rooms - 1;
      const { error: updateError } = await supabase
        .from('listings')
        .update({ 
          available_rooms: newAvailableRooms,
          available: newAvailableRooms > 0 // Set to false if no rooms left
        })
        .eq('id', listing.id);

      if (updateError) {
        console.error('Failed to update room availability:', updateError);
      }

      setShowBookingModal(false);

      try {
        const resolved = await resolvePaywallForBooking(bookingData.id);
        setPaywall(resolved);
        // The live figure, not the per-agent paywall's older number: the
        // reservation fee is a single platform-wide K10 now, and this booking
        // row has to agree with what the payment screen will actually charge.
        const fee = reservationFeeKwacha;
        await supabase
          .from('bookings')
          .update({ 
            reservation_fee: fee 
          })
          .eq('id', bookingData.id);
        Alert.alert(
          'Booking Created! 🎉',
          `Reserve it for ZMW ${fee} to unlock the location and contact details. The rest is paid to the BH Assistance directly. ${newAvailableRooms} room(s) remaining.`,
          [
            {
              text: 'Pay Later',
              style: 'cancel',
              onPress: () => navigation.navigate('MyBookings'),
            },
            {
              text: 'Pay Now',
              onPress: () => {
                // The proof-upload screen is gone; payment is the Bila
                // reservation flow now.
                navigation.navigate('ReserveListing', { listing });
              },
            },
          ]
        );
      } catch (paywallError) {
        console.error('Failed to load paywall settings', paywallError);
        Alert.alert(
          'Booking Created! 🎉',
          `Please pay the reservation fee within 3 days to secure your booking. ${newAvailableRooms} room(s) remaining.`,
          [
            { text: 'OK', onPress: () => navigation.navigate('MyBookings') },
          ]
        );
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to create booking');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Support route for students who have not paid. Every admin and union leader
   * shares one support inbox, so whoever is free answers - the student is not
   * left waiting on one person. The listing title is handed over as an opening
   * line so support knows what is being asked about.
   */
  const handleMessageAdmin = () => {
    navigation.navigate('StudentSupportChat', {
      prefill: `Hi, I have a question about "${listing.title}".`,
    });
  };

  const handleContactAgent = async () => {
    if (!user || !listing) return;
    // Second gate. The button already hides this path when unpaid, but a
    // deep link or a stale screen must not slip past it.
    if (!hasPaidReservation) {
      handleMessageAdmin();
      return;
    }
    setChatLoading(true);
    try {
      const chat = await getOrCreateChat({ listingId: listing.id, buyerId: user.id, sellerId: listing.owner_id });
      
      if (chat) {
        navigation.navigate('Chat', { chatId: chat.id });
      } else {
        Alert.alert('Error', 'Unable to start chat with the BH Assistance.');
      }
    } catch (error) {
      console.error('Failed to open chat with agent', error);
      Alert.alert('Error', 'Failed to open chat with the BH Assistance.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleVideoCallAgent = async () => {
    if (!user || !agent) {
      Alert.alert('Error', 'Unable to start call. Please try again.');
      return;
    }
    
    const phoneNumber = agent?.phone || (listing.phone_numbers && listing.phone_numbers[0]);
    if (!phoneNumber) {
      Alert.alert('No number available', 'This BH Assistance has not published a contact number.');
      return;
    }

    // Video goes through WhatsApp. The in-app call screen has no media
    // transport - it asks for audio permission and draws mute/camera
    // buttons, but nothing is streamed between the devices, so a call
    // placed through it connects nobody. Real audio and video need a
    // provider (Agora, Daily, Zego). Until one is wired in, handing off
    // is a call that actually connects rather than one that looks like it.
    await initiateWhatsAppCall(phoneNumber, 'video');
  };

  const handleVoiceCallAgent = async () => {
    if (!user || !agent) {
      Alert.alert('Error', 'Unable to start call. Please try again.');
      return;
    }
    
    const phoneNumber = agent?.phone || (listing.phone_numbers && listing.phone_numbers[0]);
    if (!phoneNumber) {
      Alert.alert('No number available', 'This BH Assistance has not published a contact number.');
      return;
    }

    // Voice uses the handset dialler, which always works.
    await initiatePhoneCall(phoneNumber);
  };

  const renderImageGallery = () => {
    const goToPrevImage = () => {
      if (currentImageIndex > 0) {
        const newIndex = currentImageIndex - 1;
        setCurrentImageIndex(newIndex);
        galleryFlatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
      }
    };
    
    const goToNextImage = () => {
      if (currentImageIndex < images.length - 1) {
        const newIndex = currentImageIndex + 1;
        setCurrentImageIndex(newIndex);
        galleryFlatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
      }
    };
    
    return (
      <Modal visible={showGallery} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.galleryModal}>
          {/* Header */}
          <View style={styles.galleryHeader}>
            <TouchableOpacity
              style={styles.galleryHeaderBtn}
              onPress={() => setShowGallery(false)}
            >
              <Ionicons name="close" size={24} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.galleryTitle}>{listing.title}</Text>
            <View style={styles.galleryHeaderBtn} />
          </View>
          
          {/* Images */}
          <FlatList
            ref={galleryFlatListRef}
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={currentImageIndex}
            getItemLayout={(data, index) => ({
              length: width,
              offset: width * index,
              index,
            })}
            onMomentumScrollEnd={(e) => {
              const index = Math.round(e.nativeEvent.contentOffset.x / width);
              setCurrentImageIndex(index);
            }}
            renderItem={({ item }) => (
              <View style={styles.fullImageContainer}>
                <RemoteImage
                  uri={item}
                  style={styles.fullImage}
                  resizeMode="contain"
                  fallbackIcon="home-outline"
                />
              </View>
            )}
            keyExtractor={(_, index) => index.toString()}
          />
          
          {/* Navigation Arrows */}
          {currentImageIndex > 0 && (
            <TouchableOpacity style={styles.galleryNavLeft} onPress={goToPrevImage}>
              <View style={styles.galleryNavBtn}>
                <Ionicons name="chevron-back" size={28} color={colors.white} />
              </View>
            </TouchableOpacity>
          )}
          {currentImageIndex < images.length - 1 && (
            <TouchableOpacity style={styles.galleryNavRight} onPress={goToNextImage}>
              <View style={styles.galleryNavBtn}>
                <Ionicons name="chevron-forward" size={28} color={colors.white} />
              </View>
            </TouchableOpacity>
          )}
          
          {/* Footer with counter and thumbnails */}
          <View style={styles.galleryFooter}>
            <View style={styles.galleryCounter}>
              <Text style={styles.galleryCounterText}>
                {currentImageIndex + 1} / {images.length}
              </Text>
            </View>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={styles.galleryThumbnails}
            >
              {images.map((img, index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => {
                    setCurrentImageIndex(index);
                    galleryFlatListRef.current?.scrollToIndex({ index, animated: true });
                  }}
                  style={[
                    styles.galleryThumb,
                    currentImageIndex === index && styles.galleryThumbActive
                  ]}
                >
                  <RemoteImage uri={img} style={styles.galleryThumbImage} showSpinner={false} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  const renderBookingModal = () => (
    <Modal visible={showBookingModal} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={[styles.bookingModal, { backgroundColor: theme.card }]}
        >
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Book This Property</Text>
            <TouchableOpacity onPress={() => setShowBookingModal(false)}>
              <Ionicons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.propertyPreview}>
              <RemoteImage uri={images[0]} style={styles.previewImage} fallbackIcon="home-outline" />
              <View style={styles.previewInfo}>
                <Text style={[styles.previewTitle, { color: theme.text }]}>{listing.title}</Text>
              <Text style={[styles.previewPrice, { color: theme.linkColor }]}>K{listing.price}/month</Text>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.text }]}>Reporting Date</Text>
              <TouchableOpacity
                style={[styles.datePickerButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => setShowDatePicker(true)}
              >
                <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                <Text style={[styles.datePickerText, { color: startDate ? theme.text : theme.textSecondary }]}>
                  {startDate || 'Select a date'}
                </Text>
                <Ionicons name="chevron-down" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {showDatePicker && (
              Platform.OS === 'ios' ? (
                <View style={[styles.iosDatePickerContainer, { backgroundColor: theme.card }]}>
                  <View style={styles.iosDatePickerHeader}>
                    <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                      <Text style={[styles.iosDatePickerCancel, { color: theme.textSecondary }]}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => {
                      const formatted = selectedDate.toISOString().split('T')[0];
                      setStartDate(formatted);
                      setShowDatePicker(false);
                    }}>
              <Text style={[styles.iosDatePickerDone, { color: theme.linkColor }]}>Done</Text>
                    </TouchableOpacity>
                  </View>
                  <DateTimePicker
                    value={selectedDate}
                    mode="date"
                    display="spinner"
                    minimumDate={new Date()}
                    onChange={(event, date) => {
                      if (date) setSelectedDate(date);
                    }}
                    style={{ height: 150 }}
                  />
                </View>
              ) : (
                <DateTimePicker
                  value={selectedDate}
                  mode="date"
                  display="default"
                  minimumDate={new Date()}
                  onChange={(event, date) => {
                    setShowDatePicker(false);
                    if (date && event.type === 'set') {
                      setSelectedDate(date);
                      const formatted = date.toISOString().split('T')[0];
                      setStartDate(formatted);
                    }
                  }}
                />
              )
            )}

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.text }]}>Additional Notes (Optional)</Text>
              <Input
                placeholder="Any special requests or questions..."
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={4}
                style={styles.textArea}
              />
            </View>

            <View style={[styles.bookingSummary, { backgroundColor: theme.surface }]}
            >
              <Text style={[styles.summaryTitle, { color: theme.text }]}>Booking Summary</Text>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Property:</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]}>{listing.title}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Location:</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]}>{listing.location}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Monthly Rate:</Text>
                <Text style={[styles.summaryValue, { color: theme.text }]}>K{listing.price}</Text>
              </View>
            </View>

            <Button
              title="Submit Booking Request"
              onPress={handleBooking}
              loading={loading}
              style={styles.modalBookButton}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* One continuous page scroll: the gallery moves away with the content,
          leaving the full viewport available for long property details. */}
      <ScrollView
        style={[styles.pageScroll, { backgroundColor: theme.background }]}
        contentContainerStyle={styles.pageScrollContent}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        nestedScrollEnabled
      >
      {/* Image Carousel */}
      <View style={styles.imageSection}>
        <FlatList
          ref={flatListRef}
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const index = Math.round(e.nativeEvent.contentOffset.x / width);
            setCurrentImageIndex(index);
          }}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => setShowGallery(true)}>
              <RemoteImage uri={item} style={styles.carouselImage} fallbackIcon="home-outline" />
            </TouchableOpacity>
          )}
          keyExtractor={(_, index) => index.toString()}
          getItemLayout={(data, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
        />
        
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <View style={styles.iconButton}>
            <Ionicons name="chevron-back" size={24} color={colors.white} />
          </View>
        </TouchableOpacity>

        {/* Floating Feature Tags - Clickable to switch images */}
        <TouchableOpacity 
          style={[styles.floatingTag, styles.floatingTagTopRight]}
          onPress={() => scrollToImage((currentImageIndex + 1) % images.length)}
        >
          <Ionicons name="camera-outline" size={14} color={colors.white} />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.floatingTag, styles.floatingTagMiddleLeft]}
          onPress={() => scrollToImage(1)}
        >
          <Ionicons name="bed-outline" size={14} color={colors.white} />
          <Text style={styles.floatingTagText}>{listing.bedrooms} Beds</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.floatingTag, styles.floatingTagMiddleRight]}
          onPress={() => scrollToImage(2)}
        >
          <Ionicons name="water-outline" size={14} color={colors.white} />
          <Text style={styles.floatingTagText}>{listing.bathrooms} Baths</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.floatingTag, styles.floatingTagBottomLeft]}
          onPress={() => scrollToImage(3)}
        >
          <Ionicons name="home-outline" size={14} color={colors.white} />
          <Text style={styles.floatingTagText}>{listing.type ? listing.type.charAt(0).toUpperCase() + listing.type.slice(1) : 'Property'}</Text>
        </TouchableOpacity>

        <View style={styles.imageIndicator}>
          <Text style={styles.imageIndicatorText}>
            {currentImageIndex + 1} / {images.length}
          </Text>
        </View>

        <TouchableOpacity style={styles.expandButton} onPress={() => setShowGallery(true)}>
          <View style={styles.iconButton}>
            <Ionicons name="scan-outline" size={20} color={colors.white} />
          </View>
        </TouchableOpacity>

        {/* Thumbnail Gallery */}
        <View style={styles.thumbnailContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbnailScroll}>
            {images.slice(0, 4).map((img, index) => (
              <TouchableOpacity 
                key={index} 
                onPress={() => scrollToImage(index)}
                style={[
                  styles.thumbnail,
                  currentImageIndex === index && styles.thumbnailActive
                ]}
              >
                <RemoteImage uri={img} style={styles.thumbnailImage} showSpinner={false} />
              </TouchableOpacity>
            ))}
            {images.length > 4 && (
              <TouchableOpacity style={styles.thumbnailMore} onPress={() => setShowGallery(true)}>
                <Text style={styles.thumbnailMoreText}>+{images.length - 4}</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>

      <View style={[styles.content, { backgroundColor: theme.background }]}>
        {/* Property Type & Rating Row */}
        <View style={styles.typeRatingRow}>
          <View style={styles.propertyTypeTag}>
            <Ionicons name="home" size={14} color={colors.primary} />
            <Text style={styles.propertyTypeText}>
              {listing.type ? listing.type.charAt(0).toUpperCase() + listing.type.slice(1).replace(/_/g, ' ') : 'Property'}
            </Text>
          </View>
          <View style={styles.ratingTag}>
            <Ionicons name="star" size={14} color="#FFB800" />
            <Text style={[styles.ratingTagText, { color: theme.textSecondary }]}>
              {agent?.average_rating?.toFixed(1) || '0.0'} ({agent?.total_ratings || 0} Reviews)
            </Text>
          </View>
        </View>

        {/* Title & Location */}
        <View style={styles.titleSection}>
          <Text style={[styles.title, { color: theme.text }]}>{listing.title}</Text>
          <View style={styles.locationRow}>
            <Ionicons name="location" size={16} color={theme.textSecondary} />
            <Text style={[styles.location, { color: theme.textSecondary }]}>{listing.location}</Text>
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={[styles.tabContainer, { borderBottomColor: theme.border }]}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'overview' && styles.tabActive]}
            onPress={() => setActiveTab('overview')}
          >
            <Text style={[styles.tabText, { color: activeTab === 'overview' ? theme.text : theme.textSecondary }]}>Overview</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'gallery' && styles.tabActive]}
            onPress={() => setActiveTab('gallery')}
          >
            <Text style={[styles.tabText, { color: activeTab === 'gallery' ? theme.text : theme.textSecondary }]}>Gallery</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'review' && styles.tabActive]}
            onPress={() => setActiveTab('review')}
          >
            <Text style={[styles.tabText, { color: activeTab === 'review' ? theme.text : theme.textSecondary }]}>Review</Text>
          </TouchableOpacity>
        </View>

        {/* Features Chips */}
        <View style={styles.featuresChipsRow}>
          <View style={[styles.featureChip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="bed-outline" size={16} color={theme.textSecondary} />
            <Text style={[styles.featureChipText, { color: theme.textSecondary }]}>{listing.bedrooms} Beds</Text>
          </View>
          <View style={[styles.featureChip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="water-outline" size={16} color={theme.textSecondary} />
            <Text style={[styles.featureChipText, { color: theme.textSecondary }]}>{listing.bathrooms} Baths</Text>
          </View>
          <View style={[styles.featureChip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="home-outline" size={16} color={theme.textSecondary} />
            <Text style={[styles.featureChipText, { color: theme.textSecondary }]}>
              {listing.type ? listing.type.charAt(0).toUpperCase() + listing.type.slice(1) : 'N/A'}
            </Text>
          </View>
          <View style={[styles.featureChip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="key-outline" size={16} color={listing.available_rooms > 0 ? colors.success : colors.error} />
            <Text style={[styles.featureChipText, { color: listing.available_rooms > 0 ? colors.success : colors.error }]}>
              {listing.available_rooms}/{listing.total_rooms} Avail
            </Text>
          </View>
        </View>

        {activeTab === 'overview' && (
          <>
            {/* Description */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Description</Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>{listing.description}</Text>
            </View>

            {/* Agent Information */}
            {agent && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>BH Assistance Information</Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('BHAssistantProfile', {
                      assistantId: agent.id,
                    })
                  }
                  style={[
                    styles.agentInfoCard,
                    { backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <RemoteImage
                    uri={agent.avatar_url}
                    bucket="avatars"
                    style={styles.agentAvatar}
                    fallbackIcon="person"
                    showSpinner={false}
                  />
                  <View style={styles.agentInfoCopy}>
                    <View style={styles.agentNameRow}>
                      <Text style={[styles.agentName, { color: theme.text }]} numberOfLines={1}>{agent.full_name}</Text>
                      <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                    </View>
                    <Text style={[styles.agentMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                      {agent.university || 'BH Assistance'}
                    </Text>
                    <View style={styles.agentRatingRow}>
                      <Ionicons name="star" size={14} color={colors.warning} />
                      <Text style={[styles.agentMeta, { color: theme.textSecondary }]}>
                        {(agent.average_rating ?? 0).toFixed(1)} · {agent.total_ratings ?? 0} reviews
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.agentOpenButton, { backgroundColor: theme.surface }]}>
                    <Ionicons name="chevron-forward" size={19} color={colors.primary} />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.agentReviewsLinkRow}
                  onPress={() => navigation.navigate('RatingsAndReviews', { sellerId: agent.id, sellerName: agent.full_name })}
                >
                  <Ionicons name="star-outline" size={16} color={theme.linkColor} />
                  <Text style={[styles.agentReviewsLinkText, { color: theme.linkColor }]}>View all reviews</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Amenities */}
            {listing.amenities && listing.amenities.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Amenities</Text>
                <View style={styles.amenitiesGrid}>
                  {listing.amenities.map((amenity, index) => (
                    <View key={index} style={[styles.amenityChip, { backgroundColor: theme.surface }]}>
                      <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                      <Text style={[styles.amenityText, { color: theme.textSecondary }]}>{amenity}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Contact details are the thing the reservation fee buys, so they
                are not shown here. The database enforces this as well, via
                get_unlocked_listing_details - hiding them in the UI alone would
                still leave them readable straight from the REST API. */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Contact Information</Text>
              <View style={[styles.contactCard, { backgroundColor: theme.surface, alignItems: 'center' }]}>
                <Ionicons name="lock-closed" size={26} color={colors.gray} />
                <Text
                  style={[styles.phoneNumber, { color: theme.text, marginTop: 8, textAlign: 'center' }]}
                >
                  Unlocks when you reserve
                </Text>
                <Text
                  style={[
                    styles.description,
                    { color: theme.textSecondary, textAlign: 'center', marginTop: 4 },
                  ]}
                >
                  Reserving shows the exact spot on the map and lets you call or message the
                  BH Assistance directly.
                </Text>
                <TouchableOpacity
                  style={[styles.contactButton, { marginTop: 12, paddingHorizontal: 20 }]}
                  onPress={() => navigation.navigate('ReserveListing', { listing })}
                >
                  <Ionicons name="lock-open" size={16} color={colors.white} />
                  <Text style={styles.contactButtonText}>Reserve to unlock</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Location */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Location</Text>
              <View style={[styles.locationCard, { backgroundColor: theme.surface }]}>
                <Ionicons name="location-sharp" size={24} color={colors.primary} />
                <View style={styles.locationInfo}>
                  <Text style={[styles.locationTitle, { color: theme.text }]}>{listing.location}</Text>
                  <Text style={[styles.locationSubtitle, { color: theme.textSecondary }]}>
                    {listing.university_proximity === 'Both' ? 'CBU & Northrise' : listing.university_proximity}
                  </Text>
                </View>
              </View>
            </View>
          </>
        )}

        {activeTab === 'gallery' && (
          <View style={styles.galleryTabContent}>
            <View style={styles.galleryGrid}>
              {images.map((img, index) => (
                <TouchableOpacity 
                  key={index} 
                  style={styles.galleryImageContainer}
                  onPress={() => {
                    setCurrentImageIndex(index);
                    setShowGallery(true);
                  }}
                >
                  <RemoteImage uri={img} style={styles.galleryImage} fallbackIcon="home-outline" />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {activeTab === 'review' && (
          <View style={styles.section}>
            {agent ? (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  navigation.navigate('RatingsAndReviews', {
                    sellerId: agent.id,
                    sellerName: agent.full_name,
                  })
                }
                style={[styles.reviewCard, { backgroundColor: theme.surface }]}
              >
                <View style={styles.reviewHeader}>
                  <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 0 }]}>BH Assistance Reviews</Text>
                  <View style={styles.reviewRating}>
                    <Ionicons name="star" size={18} color="#FFB800" />
                    <Text style={[styles.reviewRatingText, { color: theme.text }]}>{(agent.average_rating ?? 0).toFixed(1)}</Text>
                  </View>
                </View>
                <Text style={[styles.description, { color: theme.textSecondary, marginTop: spacing.sm }]}>
                  {agent.total_ratings ?? 0} review{(agent.total_ratings ?? 0) === 1 ? '' : 's'} from students
                </Text>
                <View style={styles.viewReviewsButton}>
                <Text style={[styles.viewReviewsText, { color: theme.linkColor }]}>View All Reviews</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                </View>
              </TouchableOpacity>
            ) : (
              <Text style={[styles.description, { color: theme.textSecondary }]}>No reviews available yet.</Text>
            )}
          </View>
        )}

        {/* Sits above the 120px spacer that clears the fixed action footer, so
            the banner never ends up adjacent to Reserve/Call. */}
        <View style={styles.adBannerContainer}>
          <AdBanner showLabel={false} />
        </View>

        <View style={{ height: 120 }} />
      </View>
      </ScrollView>

      {/* Footer with Price and Actions */}
      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <View style={styles.footerContent}>
          {/* Calling is part of what the fee unlocks, so these route to the
              reservation flow until it is paid. Hiding the contact card while
              leaving a call button here would defeat the point. */}
          <View style={styles.footerLeft}>
            <View style={styles.footerCallButtons}>
              <TouchableOpacity
                style={[styles.footerCallBtn, { backgroundColor: theme.surface }]}
                onPress={() =>
                  hasPaidReservation
                    ? handleVoiceCallAgent()
                    : navigation.navigate('ReserveListing', { listing })
                }
              >
                <Ionicons
                  name={hasPaidReservation ? 'call' : 'lock-closed'}
                  size={20}
                  color={hasPaidReservation ? colors.primary : colors.gray}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.footerCallBtn, { backgroundColor: theme.surface }]}
                onPress={() =>
                  hasPaidReservation
                    ? handleVideoCallAgent()
                    : navigation.navigate('ReserveListing', { listing })
                }
              >
                <Ionicons
                  name={hasPaidReservation ? 'videocam' : 'lock-closed'}
                  size={20}
                  color={hasPaidReservation ? colors.primary : colors.gray}
                />
              </TouchableOpacity>
            </View>
          </View>
          {/* Messaging is gated with calling: an open chat is a direct line to
              the assistance, so leaving it unlocked would let a student arrange
              everything without ever paying the fee.

              Unpaid students are not left with a dead button - the same tap
              opens support instead, where any admin or union leader can pick
              the conversation up. Questions about a listing still get answered;
              they just do not go straight to the assistance. */}
          <TouchableOpacity
            style={[
              styles.messageBtn,
              { borderColor: hasPaidReservation ? colors.primary : theme.border },
            ]}
            onPress={() =>
              hasPaidReservation ? handleContactAgent() : handleMessageAdmin()
            }
            disabled={chatLoading}
          >
            <Ionicons
              name={hasPaidReservation ? 'chatbubble-outline' : 'shield-checkmark-outline'}
              size={14}
              color={hasPaidReservation ? colors.primary : theme.textSecondary}
              style={{ marginRight: 5 }}
            />
            <Text
              style={[
                styles.messageBtnText,
                { color: hasPaidReservation ? colors.primary : theme.textSecondary },
              ]}
            >
              {/* Naming who the tap reaches. "Message" said nothing about
                  which of the two very different conversations it opened. */}
              {chatLoading
                ? 'Opening…'
                : hasPaidReservation
                ? `Message ${agent?.full_name?.split(' ')[0] ?? 'BH Assistance'}`
                : 'Message Admin'}
            </Text>
          </TouchableOpacity>
          {/* Reservation flow: pay the fee, unlock the pin and contact. */}
          <TouchableOpacity
            style={styles.bookNowBtn}
            onPress={() => navigation.navigate('ReserveListing', { listing })}
          >
            <Text style={styles.bookNowBtnText}>Reserve</Text>
          </TouchableOpacity>
        </View>
      </View>

      {renderImageGallery()}
      {renderBookingModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  pageScroll: { flex: 1 },
  pageScrollContent: { flexGrow: 1 },
  adBannerContainer: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  imageSection: {
    height: 440,
    position: 'relative',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  carouselImage: {
    width,
    height: 440,
  },
  backButton: {
    position: 'absolute',
    top: 40,
    left: 16,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingTag: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  floatingTagText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: typography.medium,
  },
  floatingTagTopRight: {
    top: 44,
    right: 16,
  },
  floatingTagMiddleLeft: {
    top: 140,
    left: 16,
  },
  floatingTagMiddleRight: {
    top: 180,
    right: 60,
  },
  floatingTagBottomLeft: {
    bottom: 140,
    left: 16,
  },
  imageIndicator: {
    position: 'absolute',
    bottom: 80,
    right: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  imageIndicatorText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  expandButton: {
    position: 'absolute',
    bottom: 80,
    left: 16,
  },
  thumbnailContainer: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailScroll: {
    gap: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbnail: {
    width: 52,
    height: 52,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  thumbnailActive: {
    borderColor: colors.white,
    borderWidth: 3,
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
  },
  thumbnailMore: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailMoreText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  content: {
    width: '100%',
  },
  typeRatingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  propertyTypeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  propertyTypeText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: typography.medium,
  },
  ratingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingTagText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  titleSection: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  location: {
    fontSize: typography.sm,
    color: colors.darkGray,
    marginLeft: spacing.xs,
  },
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
    marginBottom: spacing.md,
  },
  tab: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    marginRight: spacing.lg,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: typography.base,
    color: colors.gray,
    fontWeight: typography.medium,
  },
  tabTextActive: {
    color: colors.black,
    fontWeight: typography.semibold,
  },
  featuresChipsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
    flexWrap: 'wrap',
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  featureChipText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  section: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  agentInfoCard: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: 18,
    borderWidth: 1,
  },
  agentAvatar: { width: 66, height: 66, borderRadius: 17 },
  agentInfoCopy: { flex: 1, paddingHorizontal: spacing.sm },
  agentNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  agentName: { flexShrink: 1, fontSize: typography.base, fontWeight: typography.bold },
  agentMeta: { fontSize: typography.sm, lineHeight: 19 },
  agentRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  agentOpenButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  agentReviewsLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  agentReviewsLinkText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  description: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
  },
  amenitiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  amenityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundGray,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    gap: spacing.xs,
  },
  amenityText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  contactCard: {
    backgroundColor: colors.backgroundGray,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  phoneInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  phoneNumber: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  contactButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  contactButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    gap: spacing.xs,
  },
  whatsappButton: {
    backgroundColor: '#25D366',
  },
  contactButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.backgroundGray,
    padding: spacing.md,
    borderRadius: 12,
    gap: spacing.md,
  },
  locationInfo: {
    flex: 1,
  },
  locationTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  locationSubtitle: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  galleryTabContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  galleryImageContainer: {
    width: (width - spacing.lg * 2 - spacing.sm * 2) / 3,
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  galleryImage: {
    width: '100%',
    height: '100%',
  },
  reviewCard: {
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reviewRatingText: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
  },
  viewReviewsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  viewReviewsText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingBottom: spacing.lg,
  },
  footerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerCallButtons: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  footerCallBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  messageBtn: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBtnText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  bookNowBtn: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookNowBtnText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  galleryModal: {
    flex: 1,
    backgroundColor: colors.black,
  },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  galleryHeaderBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryTitle: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
    flex: 1,
    textAlign: 'center',
  },
  fullImageContainer: {
    width,
    height,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: width,
    height: height * 0.7,
  },
  galleryNavLeft: {
    position: 'absolute',
    left: 8,
    top: '50%',
    marginTop: -25,
    zIndex: 10,
  },
  galleryNavRight: {
    position: 'absolute',
    right: 8,
    top: '50%',
    marginTop: -25,
    zIndex: 10,
  },
  galleryNavBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: 40,
    paddingTop: spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    alignItems: 'center',
  },
  galleryCounter: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: spacing.md,
  },
  galleryCounterText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  galleryThumbnails: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  galleryThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  galleryThumbActive: {
    borderColor: colors.white,
  },
  galleryThumbImage: {
    width: '100%',
    height: '100%',
  },
  closeGalleryButton: {
    position: 'absolute',
    top: 40,
    right: 16,
    zIndex: 10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageCounter: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  imageCounterText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bookingModal: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingTop: spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  modalTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  propertyPreview: {
    flexDirection: 'row',
    padding: spacing.lg,
    gap: spacing.md,
  },
  previewImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
  },
  previewInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  previewTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  previewPrice: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primary,
  },
  inputGroup: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  bookingSummary: {
    margin: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
  },
  summaryTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  summaryLabel: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  summaryValue: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  modalBookButton: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: spacing.sm,
  },
  datePickerText: {
    flex: 1,
    fontSize: typography.base,
  },
  iosDatePickerContainer: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: 12,
    overflow: 'hidden',
  },
  iosDatePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  iosDatePickerCancel: {
    fontSize: typography.base,
  },
  iosDatePickerDone: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
});
