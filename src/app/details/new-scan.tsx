import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Image, BackHandler, ActivityIndicator, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Animated, { FadeIn, FadeOut, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../../components/TouchableScale';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ScannerView } from '../../components/scan/ScannerView';
import { EditorView } from '../../components/scan/EditorView';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ✅ Updated to hold both raw and cropped URIs
type PageItem = { id: string; rawUri: string; croppedUri: string; corners?: number[] };

export default function NewScanScreen() {
    const router = useRouter();
    const { theme } = useTheme();
    const insets = useSafeAreaInsets();
    
    // ✅ Updated ref payload to receive the dual-image object from Kotlin
    const scannerController = useRef<{ takePhoto: () => Promise<{ rawUri: string; croppedUri: string; corners: number[] } | null> } | null>(null);
    const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [capturedPages, setCapturedPages] = useState<PageItem[]>([]);
    const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
    const [fileName, setFileName] = useState('');
    const [insertionIndex, setInsertionIndex] = useState(0);
    const insertionAutoRef = useRef(true);

    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [activeTab, setActiveTab] = useState('DOCUMENT');
    const [flash, setFlash] = useState<'off' | 'on' | 'auto'>('auto');
    const [isAutoMode, setIsAutoMode] = useState(true);
    const [timer, setTimer] = useState<number>(0);
    const [showTimerMenu, setShowTimerMenu] = useState(false);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [isCapturing, setIsCapturing] = useState(false);

    // ✅ ANIMATION STATE ENGINE: Uses rawUri for the fly-down animation
    const [captureAnimData, setCaptureAnimData] = useState<{ rawUri: string, minX: number, minY: number, boxW: number, boxH: number } | null>(null);
    const flashOpacity = useSharedValue(0);
    const animScale = useSharedValue(1);
    const animTx = useSharedValue(0);
    const animTy = useSharedValue(0);
    const animOpacity = useSharedValue(0);

    const isAutoCapturing = useRef(false);

    useEffect(() => {
        const now = new Date();
        const timestamp = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '-');
        setFileName(`linear-scan-${timestamp}`);
    }, []);

    useEffect(() => {
        if (insertionAutoRef.current) {
            setInsertionIndex(capturedPages.length);
        } else {
            setInsertionIndex(prev => Math.min(prev, capturedPages.length));
        }
    }, [capturedPages.length]);

    useEffect(() => {
        return () => { if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current); };
    }, []);

    useEffect(() => {
        const onBackPress = () => {
            if (capturedPages.length > 0 && selectedPageId === null) {
                setShowExitConfirm(true);
                return true; 
            }
            return false; 
        };
        const backSubscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
        return () => backSubscription.remove(); 
    }, [capturedPages.length, selectedPageId]);

    const isEditMode = selectedPageId !== null;
    const activeIndex = capturedPages.findIndex(p => p.id === selectedPageId);
    const activePage = capturedPages.find(p => p.id === selectedPageId);

    const updatePageUri = (pageId: string, nextUri: string) => {
        setCapturedPages(prev => prev.map(page => (page.id === pageId ? { ...page, croppedUri: nextUri } : page)));
    };

    const deleteActivePage = () => {
        if (!selectedPageId) return;
        const selectedIndex = capturedPages.findIndex(p => p.id === selectedPageId);
        const nextPages = capturedPages.filter(p => p.id !== selectedPageId);
        const fallback = nextPages[selectedIndex - 1] ?? nextPages[selectedIndex] ?? nextPages[nextPages.length - 1] ?? null;
        setCapturedPages(nextPages);
        setSelectedPageId(fallback?.id ?? null);
    };

    const insertPagesAtLine = (pages: PageItem[]) => {
        const insertAt = insertionIndex;
        setCapturedPages(prev => { const updated = [...prev]; updated.splice(insertAt, 0, ...pages); return updated; });
        if (insertionAutoRef.current) setInsertionIndex(prev => prev + pages.length);
    };

    const insertPagesAtEnd = (pages: PageItem[]) => {
        setCapturedPages(prev => [...prev, ...pages]);
        if (insertionAutoRef.current) setInsertionIndex(capturedPages.length + pages.length);
    };

    const handleAutoDetectCapture = async () => {
        if (isAutoCapturing.current || timer > 0 || countdown !== null || isCapturing) return;
        isAutoCapturing.current = true;
        await triggerCapture();
    };

    const pickFromGallery = async (toEnd: boolean) => {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsMultipleSelection: true, quality: 0.8 });
        if (!result.canceled) {
            // Picked images don't have ML crops yet, so raw and cropped are the same
            const newPages = result.assets.map(asset => ({ id: (Date.now() + Math.random()).toString(), rawUri: asset.uri, croppedUri: asset.uri }));
            toEnd ? insertPagesAtEnd(newPages) : insertPagesAtLine(newPages);
        }
    };

    const triggerCapture = async () => {
        if (!scannerController.current || isCapturing) return;
        
        setIsCapturing(true); 
        const wasAuto = isAutoMode;
        
        try {
            const result = await scannerController.current.takePhoto();
            
            // ✅ Checks for both generated URIs
            if (result && result.rawUri && result.croppedUri) {
                setIsAutoMode(false); 

                let minX = 0, minY = 0, boxW = SCREEN_WIDTH, boxH = SCREEN_HEIGHT;
                if (result.corners && result.corners.length === 8) {
                    const xVals = [result.corners[0], result.corners[2], result.corners[4], result.corners[6]].map(v => v * SCREEN_WIDTH);
                    const yVals = [result.corners[1], result.corners[3], result.corners[5], result.corners[7]].map(v => v * SCREEN_HEIGHT);
                    minX = Math.min(...xVals);
                    minY = Math.min(...yVals);
                    boxW = Math.max(...xVals) - minX;
                    boxH = Math.max(...yVals) - minY;
                }

                setCaptureAnimData({ rawUri: result.rawUri, minX, minY, boxW, boxH });

                flashOpacity.value = 1;
                flashOpacity.value = withTiming(0, { duration: 350, easing: Easing.out(Easing.ease) });

                animScale.value = 1;
                animTx.value = 0;
                animTy.value = 0;
                animOpacity.value = 1;

                const scale = Math.min(54 / boxW, 72 / boxH);
                const startCx = minX + boxW / 2;
                const startCy = minY + boxH / 2;
                const targetCx = 16 + 27; 
                const targetCy = SCREEN_HEIGHT - 130 - insets.bottom; 

                animScale.value = withTiming(scale, { duration: 550, easing: Easing.inOut(Easing.quad) });
                animTx.value = withTiming(targetCx - startCx, { duration: 550, easing: Easing.inOut(Easing.quad) });
                animTy.value = withTiming(targetCy - startCy, { duration: 550, easing: Easing.inOut(Easing.quad) });
                animOpacity.value = withTiming(0, { duration: 550, easing: Easing.inOut(Easing.quad) });

                setTimeout(() => {
                    // ✅ Inject both URLs and coordinate data into the main application array
                    insertPagesAtLine([{ 
                        id: Date.now().toString(), 
                        rawUri: result.rawUri, 
                        croppedUri: result.croppedUri, 
                        corners: result.corners 
                    }]);
                    setCaptureAnimData(null);
                    setIsCapturing(false);
                    isAutoCapturing.current = false;
                    
                    if (wasAuto) {
                        setTimeout(() => setIsAutoMode(true), 400);
                    }
                }, 600);
            } else {
                setIsCapturing(false);
                isAutoCapturing.current = false;
            }
        } catch (error) {
            console.error("📸 Shutter Event Error:", error);
            setIsCapturing(false);
            isAutoCapturing.current = false;
        }
    };

    const handleShutterPress = () => {
        if (isCapturing) return;
        if (countdown !== null) {
            if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
            setCountdown(null); 
            return;
        }
        if (timer > 0) {
            setCountdown(timer);
            let timeLeft = timer;
            countdownIntervalRef.current = setInterval(async () => {
                timeLeft -= 1;
                setCountdown(timeLeft);
                if (timeLeft <= 0) {
                    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
                    setCountdown(null);
                    await triggerCapture();
                }
            }, 1000);
        } else {
            triggerCapture();
        }
    };

    const moveInsertionLine = (index: number) => { insertionAutoRef.current = false; setInsertionIndex(index); };
    const resetInsertionToEnd = () => { insertionAutoRef.current = true; setInsertionIndex(capturedPages.length); };

    return (
        <View style={styles.container}>
            <Animated.View style={[styles.masterHeader, { paddingTop: Math.max(insets.top, 16) }]}>
                <View style={styles.headerLeftSlot}>
                    <TouchableScale style={styles.circleActionBtn} onPress={() => {
                        if (isEditMode) {
                            setSelectedPageId(null);
                        } else if (capturedPages.length > 0) {
                            setShowExitConfirm(true);
                        } else {
                            router.back();
                        }
                    }}>
                        <MaterialIcons name={isEditMode ? "arrow-back" : "close"} size={24} color={isEditMode ? theme.text : '#ffffff'} />
                    </TouchableScale>
                </View>

                <View style={styles.headerCenterSlot}>
                    {isEditMode ? (
                        <TextInput value={fileName} onChangeText={setFileName} style={[styles.titleInput, { color: theme.text }]} numberOfLines={1} placeholder="Document title" placeholderTextColor={theme.textVariant} />
                    ) : <View style={styles.headerSpacer} />}
                </View>

                <View style={styles.headerRightSlot}>
                    {!isEditMode ? (
                        <View style={styles.utilityActionRow}>
                            <TouchableScale style={[styles.circleActionBtn, isAutoMode && { backgroundColor: theme.primary }]} onPress={() => setIsAutoMode(prev => !prev)}>
                                <MaterialIcons name={isAutoMode ? 'brightness-auto' : 'handyman'} size={22} color="#ffffff" />
                            </TouchableScale>
                            <TouchableScale style={styles.circleActionBtn} onPress={() => setFlash(f => (f === 'auto' ? 'on' : f === 'on' ? 'off' : 'auto'))}>
                                <MaterialIcons name={flash === 'auto' ? 'flash-auto' : flash === 'on' ? 'highlight' : 'flash-off'} size={22} color="#fff" />
                            </TouchableScale>
                            <TouchableScale onPress={() => setShowTimerMenu(v => !v)} style={[styles.circleActionBtn, timer > 0 && { backgroundColor: theme.primary }]}>
                                <MaterialIcons name={timer > 0 ? 'timer' : 'timer-off'} size={22} color="#ffffff" />
                            </TouchableScale>
                            {showTimerMenu && (
                                <View style={[styles.timerMenu, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                                    {[0, 3, 5, 10].map(t => (
                                        <Pressable key={t} style={styles.menuItem} onPress={() => { setTimer(t); setShowTimerMenu(false); }}>
                                            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 13 }}>{t === 0 ? 'No Timer' : `${t}s Delay`}</Text>
                                        </Pressable>
                                    ))}
                                </View>
                            )}
                        </View>
                    ) : (
                        <View style={[styles.badgeTag, { backgroundColor: theme.primaryContainer }]}>
                            <Text style={[styles.badgeText, { color: theme.primary }]}>{activeIndex + 1}/{capturedPages.length}</Text>
                        </View>
                    )}
                </View>
            </Animated.View>

            <View style={styles.contentArea}>
                <View style={styles.previewArea}>
                    {!isEditMode ? (
                        <View style={StyleSheet.absoluteFill}>
                            <ScannerView controllerRef={scannerController} activeTab={activeTab} flash={flash} isAutoMode={isAutoMode} onAutoDetect={handleAutoDetectCapture} />
                            
                            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff', opacity: flashOpacity, zIndex: 50 }]} pointerEvents="none" />
                            
                            {captureAnimData && (
                                <Animated.View style={[{
                                    position: 'absolute',
                                    left: captureAnimData.minX,
                                    top: captureAnimData.minY,
                                    width: captureAnimData.boxW,
                                    height: captureAnimData.boxH,
                                    overflow: 'hidden',
                                    borderRadius: 16,
                                    zIndex: 60,
                                    elevation: 10,
                                    transform: [
                                        { translateX: animTx },
                                        { translateY: animTy },
                                        { scale: animScale }
                                    ],
                                    opacity: animOpacity,
                                }]}>
                                    {/* ✅ Animates the RAW view cropping down into the list */}
                                    <Image 
                                        source={{ uri: captureAnimData.rawUri }} 
                                        style={{
                                            position: 'absolute',
                                            left: -captureAnimData.minX,
                                            top: -captureAnimData.minY,
                                            width: SCREEN_WIDTH,
                                            height: SCREEN_HEIGHT,
                                            resizeMode: 'cover'
                                        }} 
                                    />
                                    <View style={[StyleSheet.absoluteFill, { borderWidth: 4, borderColor: theme.primary, borderRadius: 16 }]} />
                                </Animated.View>
                            )}
                        </View>
                    ) : (
                        <Animated.View key={activePage?.id} entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={styles.editorHost}>
                            <EditorView page={activePage!} onUpdateUri={updatePageUri} />
                        </Animated.View>
                    )}
                </View>

                <View style={[styles.bottomDeckView, { backgroundColor: theme.surface, borderColor: theme.border, paddingBottom: Math.max(insets.bottom, 14) }]}>
                    <View style={styles.carouselFrame}>
                        <ScrollView horizontal scrollEnabled={true} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carouselScroll}>
                            <Pressable style={styles.insertionTapTrack} onPress={() => moveInsertionLine(0)}>
                                <View style={[styles.insertionLine, { backgroundColor: insertionIndex === 0 ? theme.primary : 'transparent' }]} />
                            </Pressable>
                            {capturedPages.map((page, index) => (
                                <React.Fragment key={page.id}>
                                    <TouchableScale style={[styles.thumbnailBorderBox, selectedPageId === page.id && { borderColor: theme.primary, borderWidth: 2 }]} onPress={() => setSelectedPageId(page.id)}>
                                        {/* ✅ Displaying the flattened homography crop image in the carousel */}
                                        <Image source={{ uri: page.croppedUri }} style={styles.thumbImg} />
                                        <View style={[styles.counterIndicator, { backgroundColor: theme.primary }]}><Text style={styles.counterText}>{index + 1}</Text></View>
                                    </TouchableScale>
                                    <Pressable style={styles.insertionTapTrack} onPress={() => moveInsertionLine(index + 1)}>
                                        <View style={[styles.insertionLine, { backgroundColor: insertionIndex === index + 1 ? theme.primary : 'transparent' }]} />
                                    </Pressable>
                                </React.Fragment>
                            ))}
                            <TouchableScale style={[styles.addPageDashedBtn, { borderColor: theme.border, backgroundColor: theme.background }]} onPress={() => { resetInsertionToEnd(); pickFromGallery(true); }}>
                                <MaterialIcons name="add-photo-alternate" size={22} color={theme.textVariant} />
                            </TouchableScale>
                        </ScrollView>
                    </View>

                    {!isEditMode && (
                        <View style={styles.tabSelector}>
                            {['DOCUMENT', 'ID CARD', 'PASSPORT', 'BOOK'].map(tab => (
                                <Pressable key={tab} onPress={() => setActiveTab(tab)} style={styles.tabBtn}>
                                    <Text style={[styles.tabText, { color: activeTab === tab ? theme.primary : theme.textVariant }, activeTab === tab && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}>{tab}</Text>
                                </Pressable>
                            ))}
                        </View>
                    )}

                    <View style={styles.executionActionControlRow}>
                        <TouchableScale style={[styles.squareActionDeckBtn, { backgroundColor: theme.surfaceVariant }]} onPress={isEditMode ? () => setSelectedPageId(null) : () => pickFromGallery(false)}>
                            <MaterialIcons name={isEditMode ? 'cameraswitch' : 'photo-library'} size={24} color={theme.text} />
                        </TouchableScale>

                        {isEditMode ? (
                            <View style={styles.editorCenterActions}>
                                <TouchableScale style={[styles.lifecycleActionBtn, { borderColor: theme.border, backgroundColor: theme.background }]} onPress={() => setSelectedPageId(capturedPages[activeIndex - 1]?.id ?? null)}>
                                    <MaterialIcons name="refresh" size={18} color={theme.text} />
                                    <Text style={[styles.lifecycleBtnLabel, { color: theme.text }]}>RETAKE</Text>
                                </TouchableScale>
                                <TouchableScale style={[styles.lifecycleActionBtn, { borderColor: theme.error + '40', backgroundColor: theme.background }]} onPress={deleteActivePage}>
                                    <MaterialIcons name="delete-sweep" size={18} color={theme.error} />
                                    <Text style={[styles.lifecycleBtnLabel, { color: theme.error }]}>DELETE</Text>
                                </TouchableScale>
                            </View>
                        ) : (
                            <TouchableScale 
                                style={[styles.shutterOuterRing, isCapturing && { opacity: 0.7 }]} 
                                onPress={handleShutterPress}
                                disabled={isCapturing}
                            >
                                <View style={[styles.shutterInnerSolidCore, { backgroundColor: theme.primary }, isCapturing && { transform: [{ scale: 0.85 }] }]}>
                                    {isCapturing ? (
                                        <ActivityIndicator color="#ffffff" size="small" />
                                    ) : countdown !== null ? (
                                        <Text style={styles.shutterCountdownText}>{countdown}</Text>
                                    ) : (
                                        <View style={styles.shutterInnerDot} />
                                    )}
                                </View>
                            </TouchableScale>
                        )}

                        <TouchableScale style={[styles.squareActionDeckBtn, { backgroundColor: theme.primary }, capturedPages.length === 0 && styles.disabledElementActionState]} onPress={isEditMode ? () => console.log('Save Package Bundle') : () => setSelectedPageId(capturedPages[capturedPages.length - 1]?.id || null)} disabled={capturedPages.length === 0}>
                            <MaterialIcons name={isEditMode ? 'save-alt' : 'arrow-forward'} size={24} color="#ffffff" />
                        </TouchableScale>
                    </View>
                </View>
            </View>

            <ConfirmDialog visible={showExitConfirm} title="Discard Session?" message="Exiting will discard all captured pages and edits." confirmText="Discard" cancelText="Resume" onConfirm={() => { setShowExitConfirm(false); router.back(); }} onCancel={() => setShowExitConfirm(false)} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    masterHeader: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, zIndex: 30 },
    headerLeftSlot: { width: 44, alignItems: 'flex-start' },
    headerCenterSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    headerRightSlot: { minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
    circleActionBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.15)' },
    utilityActionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerSpacer: { flex: 1 },
    titleInput: { width: '100%', maxWidth: 200, fontSize: 16, fontWeight: '700', textAlign: 'center', paddingVertical: 0 },
    badgeTag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    contentArea: { flex: 1, minHeight: 0 },
    previewArea: { flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' },
    editorHost: { flex: 1, minHeight: 0, paddingTop: 76, overflow: 'hidden', zIndex: 10, position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    bottomDeckView: { width: '100%', alignSelf: 'stretch', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, overflow: 'hidden', paddingTop: 12 },
    carouselFrame: { height: 82, justifyContent: 'center' },
    carouselScroll: { paddingHorizontal: 16, alignItems: 'center' },
    insertionTapTrack: { width: 16, height: 74, justifyContent: 'center', alignItems: 'center' },
    insertionLine: { width: 3, height: 50, borderRadius: 1.5 },
    thumbnailBorderBox: { width: 54, height: 72, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.1)', overflow: 'hidden', position: 'relative', backgroundColor: '#e2e8f0' },
    thumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
    counterIndicator: { position: 'absolute', top: -4, right: -4, width: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#fff' },
    counterText: { color: '#fff', fontSize: 9, fontWeight: '800' },
    addPageDashedBtn: { width: 54, height: 72, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
    tabSelector: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 14 },
    tabBtn: { paddingVertical: 4, paddingHorizontal: 4 },
    tabText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, paddingBottom: 2 },
    executionActionControlRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8, minHeight: 80 },
    squareActionDeckBtn: { width: 52, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    shutterOuterRing: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#e2e8f0', padding: 4, justifyContent: 'center', alignItems: 'center' },
    shutterInnerSolidCore: { width: '100%', height: '100%', borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
    shutterInnerDot: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.95)' },
    shutterCountdownText: { color: '#ffffff', fontSize: 22, fontWeight: '900' },
    editorCenterActions: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 8 },
    lifecycleActionBtn: { flex: 1, minWidth: 108, height: 46, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
    lifecycleBtnLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
    timerMenu: { position: 'absolute', top: 52, right: 0, borderRadius: 14, padding: 6, width: 132, elevation: 12, zIndex: 99, borderWidth: StyleSheet.hairlineWidth },
    menuItem: { paddingVertical: 12, paddingHorizontal: 14 },
    disabledElementActionState: { opacity: 0.3 }
});