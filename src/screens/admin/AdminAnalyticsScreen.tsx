import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { BarChart, LineChart, PieChart } from 'react-native-chart-kit';
import { useTheme } from '../../context/ThemeContext';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import {
  AnalyticsRangeDays,
  AdminAnalyticsData,
  DistributionPoint,
  fetchAdminAnalyticsData,
} from '../../services/adminAnalyticsService';
import { borderRadius, colors, shadows, spacing, typography } from '../../theme';

const rangeOptions: AnalyticsRangeDays[] = [7, 30, 90];
const maxGraphPoints = 12;

const formatCurrency = (value: number) => `K${Math.round(value).toLocaleString()}`;

const formatDelta = (value: number) => {
  if (value > 0) return `+${value}`;
  return `${value}`;
};

const DistributionBars = ({
  title,
  data,
  themeText,
  themeTextSecondary,
}: {
  title: string;
  data: DistributionPoint[];
  themeText: string;
  themeTextSecondary: string;
}) => {
  const total = Math.max(1, data.reduce((sum, item) => sum + item.value, 0));

  return (
    <View style={styles.chartBlock}>
      <Text style={[styles.chartBlockTitle, { color: themeText }]}>{title}</Text>
      <View style={styles.distributionStack}>
        {data.map((item) => {
          const percentage = Math.round((item.value / total) * 100);
          return (
            <View key={`${title}-${item.label}`} style={styles.distributionRow}>
              <View style={styles.distributionHeader}>
                <Text style={[styles.distributionLabel, { color: themeText }]}>{item.label}</Text>
                <Text style={[styles.distributionMeta, { color: themeTextSecondary }]}>
                  {item.value} ({percentage}%)
                </Text>
              </View>
              <View style={styles.distributionTrack}>
                <View
                  style={[
                    styles.distributionFill,
                    {
                      width: `${Math.max(4, percentage)}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

export const AdminAnalyticsScreen = () => {
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const [range, setRange] = useState<AnalyticsRangeDays>(30);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chartWidth = Math.max(280, width - spacing.lg * 2 - spacing.md * 2);

  const chartConfig = useMemo(
    () => ({
      backgroundGradientFrom: theme.card,
      backgroundGradientTo: theme.card,
      backgroundGradientFromOpacity: 1,
      backgroundGradientToOpacity: 1,
      decimalPlaces: 0,
      color: (opacity = 1) => (isDarkMode ? `rgba(255,255,255,${opacity})` : `rgba(26,60,52,${opacity})`),
      labelColor: (opacity = 1) => (isDarkMode ? `rgba(229,231,235,${opacity})` : `rgba(75,85,99,${opacity})`),
      propsForBackgroundLines: {
        stroke: isDarkMode ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.22)',
      },
      propsForDots: {
        r: '3',
        strokeWidth: '1.5',
        stroke: isDarkMode ? '#0F172A' : '#FFFFFF',
      },
    }),
    [theme.card, isDarkMode]
  );

  const loadAnalytics = useCallback(async (selectedRange: AnalyticsRangeDays) => {
    try {
      setError(null);
      const data = await fetchAdminAnalyticsData(selectedRange);
      setAnalytics(data);
    } catch (fetchError: any) {
      console.error('Error loading admin analytics:', fetchError);
      setError(fetchError?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadAnalytics(range);
  }, [range, loadAnalytics]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadAnalytics(range);
  };

  const kpiCards = useMemo(
    () => [
      { key: 'users', label: 'Students', value: analytics?.totals.users ?? 0, icon: 'people', color: '#0EA5E9' },
      { key: 'listings', label: 'Listings', value: analytics?.totals.listings ?? 0, icon: 'home', color: '#22C55E' },
      { key: 'bookings', label: 'Bookings', value: analytics?.totals.bookings ?? 0, icon: 'calendar', color: '#F97316' },
      {
        key: 'revenue',
        label: 'Revenue',
        value: formatCurrency(analytics?.totals.revenue ?? 0),
        icon: 'cash',
        color: '#7C3AED',
      },
    ],
    [analytics]
  );

  const sampledTrend = useMemo(() => {
    const source = analytics?.trend || [];
    if (source.length <= maxGraphPoints) return source;

    const step = Math.ceil(source.length / maxGraphPoints);
    return source.filter((_, index) => index % step === 0).slice(0, maxGraphPoints);
  }, [analytics?.trend]);

  const condensedLabels = useMemo(() => {
    if (sampledTrend.length <= 8) {
      return sampledTrend.map((point) => point.label);
    }

    return sampledTrend.map((point, index) => (index % 2 === 0 ? point.label : ''));
  }, [sampledTrend]);

  const growthLineData = useMemo(
    () => ({
      labels: condensedLabels,
      datasets: [
        {
          data: sampledTrend.map((point) => point.users),
          color: () => '#0EA5E9',
          strokeWidth: 2,
        },
        {
          data: sampledTrend.map((point) => point.listings),
          color: () => '#22C55E',
          strokeWidth: 2,
        },
        {
          data: sampledTrend.map((point) => point.bookings),
          color: () => '#F97316',
          strokeWidth: 2,
        },
      ],
      legend: ['Students', 'Listings', 'Bookings'],
    }),
    [sampledTrend, condensedLabels]
  );

  const growthSummary = useMemo(() => {
    const current = sampledTrend[sampledTrend.length - 1];
    const previous = sampledTrend[sampledTrend.length - 2];

    return {
      students: {
        value: current?.users ?? 0,
        delta: (current?.users ?? 0) - (previous?.users ?? 0),
      },
      listings: {
        value: current?.listings ?? 0,
        delta: (current?.listings ?? 0) - (previous?.listings ?? 0),
      },
      bookings: {
        value: current?.bookings ?? 0,
        delta: (current?.bookings ?? 0) - (previous?.bookings ?? 0),
      },
    };
  }, [sampledTrend]);

  const revenueLineData = useMemo(
    () => ({
      labels: condensedLabels,
      datasets: [
        {
          data: sampledTrend.map((point) => Math.round(point.revenue)),
          color: () => '#7C3AED',
          strokeWidth: 2,
        },
      ],
      legend: ['Revenue'],
    }),
    [sampledTrend, condensedLabels]
  );

  const revenueSummary = useMemo(() => {
    const values = sampledTrend.map((point) => point.revenue);
    const total = values.reduce((sum, value) => sum + value, 0);
    const avg = values.length > 0 ? total / values.length : 0;
    const latest = values[values.length - 1] ?? 0;
    const previous = values[values.length - 2] ?? 0;

    return {
      total,
      avg,
      latest,
      delta: latest - previous,
    };
  }, [sampledTrend]);

  const listingBarData = useMemo(
    () => ({
      labels: (analytics?.listingTypes || []).slice(0, 6).map((item) => item.label.slice(0, 6)),
      datasets: [
        {
          data: (analytics?.listingTypes || []).slice(0, 6).map((item) => item.value),
        },
      ],
    }),
    [analytics?.listingTypes]
  );

  const universityBarData = useMemo(
    () => ({
      labels: (analytics?.universityDistribution || []).slice(0, 6).map((item) => item.label.slice(0, 6)),
      datasets: [
        {
          data: (analytics?.universityDistribution || []).slice(0, 6).map((item) => item.value),
        },
      ],
    }),
    [analytics?.universityDistribution]
  );

  const bookingPieData = useMemo(
    () =>
      (analytics?.bookingStatus || []).map((item) => ({
        name: item.label,
        population: item.value,
        color: item.color,
        legendFontColor: isDarkMode ? '#E5E7EB' : '#374151',
        legendFontSize: 12,
      })),
    [analytics?.bookingStatus, isDarkMode]
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Analytics</Text>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>Growth and performance insights</Text>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.rangeRow}>
          {rangeOptions.map((option) => {
            const selected = option === range;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.rangeChip,
                  {
                    backgroundColor: selected ? colors.primary : theme.card,
                    borderColor: selected ? colors.primary : theme.border,
                  },
                ]}
                onPress={() => setRange(option)}
              >
                <Text style={[styles.rangeText, { color: selected ? colors.white : theme.text }]}>{option}d</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <View style={[styles.loadingCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading analytics...</Text>
          </View>
        ) : error ? (
          <View style={[styles.errorCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="alert-circle" size={20} color={colors.error} />
            <Text style={[styles.errorText, { color: theme.text }]}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => void loadAnalytics(range)}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.kpiGrid}>
              {kpiCards.map((card) => (
                <View key={card.key} style={[styles.kpiCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <View style={[styles.kpiIcon, { backgroundColor: card.color }]}>
                    <Ionicons name={card.icon as any} size={16} color={colors.white} />
                  </View>
                  <Text style={[styles.kpiValue, { color: theme.text }]}>{card.value}</Text>
                  <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>{card.label}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Growth Trend</Text>
              <LineChart
                data={growthLineData}
                width={chartWidth}
                height={220}
                chartConfig={chartConfig}
                bezier
                withShadow={false}
                withInnerLines
                withVerticalLines={false}
                segments={4}
                style={styles.chartCanvas}
              />
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#0EA5E9' }]} />
                  <Text style={[styles.legendText, { color: theme.text }]}>Students: {growthSummary.students.value}</Text>
                  <Text style={[styles.legendDelta, { color: growthSummary.students.delta >= 0 ? colors.success : colors.error }]}>
                    {formatDelta(growthSummary.students.delta)}
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#22C55E' }]} />
                  <Text style={[styles.legendText, { color: theme.text }]}>Listings: {growthSummary.listings.value}</Text>
                  <Text style={[styles.legendDelta, { color: growthSummary.listings.delta >= 0 ? colors.success : colors.error }]}>
                    {formatDelta(growthSummary.listings.delta)}
                  </Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#F97316' }]} />
                  <Text style={[styles.legendText, { color: theme.text }]}>Bookings: {growthSummary.bookings.value}</Text>
                  <Text style={[styles.legendDelta, { color: growthSummary.bookings.delta >= 0 ? colors.success : colors.error }]}>
                    {formatDelta(growthSummary.bookings.delta)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Revenue Trend</Text>
              <LineChart
                data={revenueLineData}
                width={chartWidth}
                height={210}
                chartConfig={chartConfig}
                bezier
                yAxisLabel="K"
                withShadow={false}
                withVerticalLines={false}
                segments={4}
                style={styles.chartCanvas}
              />
              <View style={styles.summaryRow}>
                <View style={[styles.summaryPill, { backgroundColor: isDarkMode ? '#1F2937' : colors.primaryMuted }]}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Range Total</Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(revenueSummary.total)}</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: isDarkMode ? '#1F2937' : colors.primaryMuted }]}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Avg / Day</Text>
                  <Text style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(revenueSummary.avg)}</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: isDarkMode ? '#1F2937' : colors.primaryMuted }]}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Latest Delta</Text>
                  <Text style={[styles.summaryValue, { color: revenueSummary.delta >= 0 ? colors.success : colors.error }]}>
                    {formatCurrency(revenueSummary.delta)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Booking Status</Text>
              {bookingPieData.length > 0 ? (
                <PieChart
                  data={bookingPieData}
                  width={chartWidth}
                  height={190}
                  accessor="population"
                  backgroundColor="transparent"
                  chartConfig={chartConfig}
                  paddingLeft="8"
                  absolute
                />
              ) : (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No booking status data.</Text>
              )}
            </View>

            <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Listings by Type</Text>
              {listingBarData.labels.length > 0 ? (
                <BarChart
                  data={listingBarData}
                  width={chartWidth}
                  height={220}
                  chartConfig={chartConfig}
                  yAxisLabel=""
                  yAxisSuffix=""
                  fromZero
                  segments={4}
                  verticalLabelRotation={25}
                  showValuesOnTopOfBars
                  style={styles.chartCanvas}
                />
              ) : (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No listing distribution data.</Text>
              )}
              <DistributionBars
                title="Breakdown"
                data={analytics?.listingTypes || []}
                themeText={theme.text}
                themeTextSecondary={theme.textSecondary}
              />
            </View>

            <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>University Distribution</Text>
              {universityBarData.labels.length > 0 ? (
                <BarChart
                  data={universityBarData}
                  width={chartWidth}
                  height={220}
                  chartConfig={chartConfig}
                  yAxisLabel=""
                  yAxisSuffix=""
                  fromZero
                  segments={4}
                  verticalLabelRotation={25}
                  showValuesOnTopOfBars
                  style={styles.chartCanvas}
                />
              ) : (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No university data.</Text>
              )}
              <DistributionBars
                title="Breakdown"
                data={analytics?.universityDistribution || []}
                themeText={theme.text}
                themeTextSecondary={theme.textSecondary}
              />
            </View>
          </>
        )}
      </ScrollView>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  headerSubtitle: {
    marginTop: spacing.xs,
    fontSize: typography.sm,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
    paddingBottom: spacing['3xl'],
  },
  rangeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  rangeChip: {
    borderWidth: 1,
    borderRadius: borderRadius.full,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  rangeText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  loadingCard: {
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    fontSize: typography.sm,
  },
  errorCard: {
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorText: {
    fontSize: typography.sm,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  retryText: {
    color: colors.white,
    fontWeight: typography.semibold,
    fontSize: typography.sm,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  kpiCard: {
    width: '48%',
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  kpiIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  kpiValue: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  kpiLabel: {
    marginTop: spacing.xs,
    fontSize: typography.sm,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginBottom: spacing.sm,
  },
  chartCanvas: {
    borderRadius: borderRadius.md,
    marginVertical: spacing.xs,
  },
  legendRow: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: borderRadius.full,
  },
  legendText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  legendDelta: {
    marginLeft: 'auto',
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  summaryPill: {
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minWidth: 110,
  },
  summaryLabel: {
    fontSize: typography.xs,
  },
  summaryValue: {
    marginTop: spacing.xs,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  chartBlock: {
    marginBottom: spacing.md,
  },
  chartBlockTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
    color: colors.darkGray,
  },
  distributionStack: {
    gap: spacing.sm,
  },
  distributionRow: {
    gap: spacing.xs,
  },
  distributionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  distributionLabel: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textTransform: 'capitalize',
  },
  distributionMeta: {
    fontSize: typography.xs,
    color: colors.gray,
  },
  distributionTrack: {
    height: 10,
    borderRadius: borderRadius.full,
    backgroundColor: colors.borderGray,
    overflow: 'hidden',
  },
  distributionFill: {
    height: '100%',
    borderRadius: borderRadius.full,
  },
  emptyText: {
    fontSize: typography.sm,
    marginTop: spacing.xs,
  },
});
