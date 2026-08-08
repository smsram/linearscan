import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withTiming, interpolate } from 'react-native-reanimated';
import { useIsFocused, useRouter } from 'expo-router'; // Added useRouter
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../../components/TouchableScale';

const MOCK_DOCS = [
  { id: '1', title: 'Tax Invoice.pdf', date: 'Oct 24, 2023', size: '2.4 MB', icon: 'picture-as-pdf' },
  { id: '2', title: 'Project Notes.txt', date: 'Oct 22, 2023', size: '12 KB', icon: 'description' },
  { id: '3', title: 'NDA_AcmeCorp.pdf', date: 'Oct 15, 2023', size: '1.1 MB', icon: 'gavel' },
  { id: '4', title: 'Dinner_Receipt.jpg', date: 'Oct 10, 2023', size: '4.8 MB', icon: 'image' },
];

const SlideTransition = ({ children, delay, isFab = false }: { children: React.ReactNode, delay: number, isFab?: boolean }) => {
  const isFocused = useIsFocused();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (isFocused) {
      progress.value = 0;
      progress.value = withDelay(delay, withTiming(1, { duration: 350 }));
    } else {
      progress.value = withTiming(2, { duration: 250 });
    }
  }, [isFocused]);

  const animatedStyle = useAnimatedStyle(() => {
    const offsetArrival = isFab ? 60 : 50; 
    const offsetExit = isFab ? 60 : -50; 
    const translateValue = interpolate(progress.value, [0, 1, 2], [offsetArrival, 0, offsetExit]);
    
    return {
      opacity: interpolate(progress.value, [0, 1, 2], [0, 1, 0]),
      transform: [isFab ? { translateY: translateValue } : { translateX: translateValue }]
    };
  });

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
};

export default function DashboardScreen() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter(); // Root navigator router layout hook
  
  const isTablet = width > 768;
  const exactCardWidth = isTablet ? (width - 32 - 12) / 2 : width - 32;

  const animatedContainerStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(theme.background, { duration: 300 })
  }));

  return (
    <Animated.View style={[styles.container, animatedContainerStyle]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <SlideTransition delay={50}>
          <View style={[styles.statusCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.statusTextContainer}>
              <Text style={[styles.statusLabel, { color: theme.primary }]}>STORAGE STATUS</Text>
              <Text style={[styles.statusHeadline, { color: theme.text }]}>45% Utilized</Text>
              <Text style={[styles.statusSubline, { color: theme.textVariant }]}>128 Documents Vaulted</Text>
            </View>
            <View style={[styles.statusIconWrapper, { backgroundColor: theme.primaryContainer }]}>
              <MaterialIcons name="cloud-done" size={28} color={theme.primary} />
            </View>
          </View>
        </SlideTransition>

        <SlideTransition delay={100}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Documents</Text>
            <TouchableScale><Text style={[styles.viewAllText, { color: theme.primary }]}>View All</Text></TouchableScale>
          </View>
        </SlideTransition>

        <View style={styles.listContainer}>
          {MOCK_DOCS.map((doc, index) => (
            <SlideTransition key={doc.id} delay={150 + (index * 60)}>
              <TouchableScale 
                style={[styles.listItem, { width: exactCardWidth, backgroundColor: theme.surface, borderColor: theme.border }]} 
                scaleTo={0.96}
              >
                <View style={[styles.fileIconBox, { backgroundColor: theme.background }]}>
                  <MaterialIcons name={doc.icon as any} size={24} color={theme.primary} />
                </View>
                <View style={styles.docInfo}>
                  <Text style={[styles.docTitle, { color: theme.text }]} numberOfLines={1}>{doc.title}</Text>
                  <Text style={[styles.docSubline, { color: theme.textVariant }]}>{doc.date}  •  {doc.size}</Text>
                </View>
                <MaterialIcons name="more-vert" size={20} color={theme.textVariant} />
              </TouchableScale>
            </SlideTransition>
          ))}
        </View>
      </ScrollView>

      {/* FAB with clean non-spring compression feedback and navigation routing hooks */}
      <View style={styles.fabWrapper}>
        <SlideTransition delay={300} isFab={true}>
          <TouchableScale 
            style={[styles.fab, { backgroundColor: theme.primary, shadowColor: theme.primary }]} 
            scaleTo={0.94}
            onPress={() => router.push('/details/new-scan')} // Navigates seamlessly to your camera sensor route profile
          >
            <MaterialIcons name="document-scanner" size={22} color="#ffffff" />
            <Text style={styles.fabText}>Scan</Text>
          </TouchableScale>
        </SlideTransition>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' }, scrollContent: { padding: 16, paddingBottom: 100 },
  statusCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 28 },
  statusTextContainer: { flex: 1, gap: 4 }, statusLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  statusHeadline: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }, statusSubline: { fontSize: 14, fontWeight: '500' },
  statusIconWrapper: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 }, viewAllText: { fontSize: 14, fontWeight: '600' },
  listContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  listItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  fileIconBox: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  docInfo: { flex: 1, justifyContent: 'center', gap: 2 }, docTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  docSubline: { fontSize: 13, fontWeight: '400' }, 
  fabWrapper: { position: 'absolute', bottom: 24, right: 20 },
  fab: { height: 56, paddingHorizontal: 24, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, elevation: 6, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
  fabText: { color: '#ffffff', fontSize: 16, fontWeight: '700', letterSpacing: 0.2 }
});