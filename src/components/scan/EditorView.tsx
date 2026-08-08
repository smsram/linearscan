import { MaterialIcons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PanResponder, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon, Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { TouchableScale } from '../TouchableScale';

import { applyDocumentFilter } from '../../../modules/doc-scanner';
import { AdjustOptions } from './AdjustOptions';
import { FiltersOptions, ScanFilter } from './FiltersOptions';

interface EditorViewProps {
    page: { id: string; rawUri: string; croppedUri: string; corners?: number[] };
    onUpdateUri: (pageId: string, newUri: string) => void;
}

type ActiveEditorSubTab = 'GEOMETRY' | 'FILTERS' | 'ADJUST' | 'CLEAN' | 'ANNOTATE' | null;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const EditorView = ({ page, onUpdateUri }: EditorViewProps) => {
    const { theme } = useTheme();

    const [activeSection, setActiveSection] = useState<ActiveEditorSubTab>('GEOMETRY');
    const [activeTheme, setActiveTheme] = useState<ScanFilter>('Original');
    const [isProcessing, setIsProcessing] = useState(false);
    
    const cleanCropUri = useRef<string>(page.croppedUri);
    const [filteredUri, setFilteredUri] = useState<string>(page.croppedUri);

    const [brightness, setBrightness] = useState(0);
    const [contrast, setContrast] = useState(0);
    const [exposure, setExposure] = useState(0);
    const [sharpness, setSharpness] = useState(0);

    const [uiRotation, setUiRotation] = useState(0);
    const [uiFlipX, setUiFlipX] = useState(false);

    const [isCropping, setIsCropping] = useState(false);
    
    // ✅ MAGNIFIER STATE
    const [magnifier, setMagnifier] = useState<{ x: number, y: number } | null>(null);

    const displayUri = isCropping ? page.rawUri : filteredUri;

    const [layout, setLayout] = useState({ width: 320, height: 452 });
    
    const [cropBox, setCropBox] = useState({
        tl: { x: 20, y: 20 }, tr: { x: 300, y: 20 },
        bl: { x: 20, y: 432 }, br: { x: 300, y: 432 }
    });

    const startBox = useRef(JSON.parse(JSON.stringify(cropBox)));

    const handleThemeSelect = async (selectedTheme: ScanFilter) => {
        if (selectedTheme === activeTheme) return;
        setIsProcessing(true);
        setActiveTheme(selectedTheme);
        try {
            if (selectedTheme === 'Original') {
                setFilteredUri(cleanCropUri.current);
                onUpdateUri(page.id, cleanCropUri.current);
            } else {
                const newImage = await applyDocumentFilter(cleanCropUri.current, selectedTheme);
                setFilteredUri(newImage);
                onUpdateUri(page.id, newImage); 
            }
        } catch (error) { console.error(error); } finally { setIsProcessing(false); }
    };

    const dynamicRotationScale = useMemo(() => {
        if (uiRotation === 90 || uiRotation === 270) {
            return Math.min(layout.width / layout.height, 1 / 1.414);
        }
        return 1;
    }, [uiRotation, layout]);

    // ✅ FIXED: Drag boundaries strictly prevent crossing over to ensure math never breaks/freezes
    const createCornerResponder = (corner: 'tl' | 'tr' | 'bl' | 'br') => {
        return PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onPanResponderGrant: () => {
                startBox.current = JSON.parse(JSON.stringify(cropBox));
                setMagnifier(startBox.current[corner]);
            },
            onPanResponderMove: (_, gestureState) => {
                const start = startBox.current;
                let nx = start[corner].x + gestureState.dx;
                let ny = start[corner].y + gestureState.dy;
                const minGap = 40;

                if (corner === 'tl') {
                    nx = clamp(nx, 0, Math.min(start.tr.x, start.br.x) - minGap);
                    ny = clamp(ny, 0, Math.min(start.bl.y, start.br.y) - minGap);
                } else if (corner === 'tr') {
                    nx = clamp(nx, Math.max(start.tl.x, start.bl.x) + minGap, layout.width);
                    ny = clamp(ny, 0, Math.min(start.br.y, start.bl.y) - minGap);
                } else if (corner === 'bl') {
                    nx = clamp(nx, 0, Math.min(start.br.x, start.tr.x) - minGap);
                    ny = clamp(ny, Math.max(start.tl.y, start.tr.y) + minGap, layout.height);
                } else if (corner === 'br') {
                    nx = clamp(nx, Math.max(start.bl.x, start.tl.x) + minGap, layout.width);
                    ny = clamp(ny, Math.max(start.tr.y, start.tl.y) + minGap, layout.height);
                }

                setMagnifier({ x: nx, y: ny });
                setCropBox(prev => ({ ...prev, [corner]: { x: nx, y: ny } }));
            },
            onPanResponderRelease: () => setMagnifier(null),
            onPanResponderTerminate: () => setMagnifier(null)
        });
    };

    const createEdgeResponder = (edge: 'top' | 'bottom' | 'left' | 'right') => {
        return PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onPanResponderGrant: () => {
                startBox.current = JSON.parse(JSON.stringify(cropBox));
            },
            onPanResponderMove: (_, gestureState) => {
                const start = startBox.current;
                let mag = { x: 0, y: 0 };
                const minGap = 40;

                setCropBox(prev => {
                    const next = { ...prev };
                    if (edge === 'top') {
                        const ny = clamp(start.tl.y + gestureState.dy, 0, Math.min(start.bl.y, start.br.y) - minGap);
                        next.tl.y = ny; next.tr.y = ny;
                        mag = { x: (next.tl.x + next.tr.x) / 2, y: ny };
                    } else if (edge === 'bottom') {
                        const ny = clamp(start.bl.y + gestureState.dy, Math.max(start.tl.y, start.tr.y) + minGap, layout.height);
                        next.bl.y = ny; next.br.y = ny;
                        mag = { x: (next.bl.x + next.br.x) / 2, y: ny };
                    } else if (edge === 'left') {
                        const nx = clamp(start.tl.x + gestureState.dx, 0, Math.min(start.tr.x, start.br.x) - minGap);
                        next.tl.x = nx; next.bl.x = nx;
                        mag = { x: nx, y: (next.tl.y + next.bl.y) / 2 };
                    } else if (edge === 'right') {
                        const nx = clamp(start.tr.x + gestureState.dx, Math.max(start.tl.x, start.bl.x) + minGap, layout.width);
                        next.tr.x = nx; next.br.x = nx;
                        mag = { x: nx, y: (next.tr.y + next.br.y) / 2 };
                    }
                    setMagnifier(mag);
                    return next;
                });
            },
            onPanResponderRelease: () => setMagnifier(null),
            onPanResponderTerminate: () => setMagnifier(null)
        });
    };

    const responders = useMemo(() => ({
        tl: createCornerResponder('tl'), tr: createCornerResponder('tr'),
        bl: createCornerResponder('bl'), br: createCornerResponder('br'),
        top: createEdgeResponder('top'), bottom: createEdgeResponder('bottom'),
        left: createEdgeResponder('left'), right: createEdgeResponder('right')
    }), [layout, cropBox]);

    const midpoints = useMemo(() => ({
        top: { x: (cropBox.tl.x + cropBox.tr.x) / 2, y: (cropBox.tl.y + cropBox.tr.y) / 2 },
        bottom: { x: (cropBox.bl.x + cropBox.br.x) / 2, y: (cropBox.bl.y + cropBox.br.y) / 2 },
        left: { x: (cropBox.tl.x + cropBox.bl.x) / 2, y: (cropBox.tl.y + cropBox.bl.y) / 2 },
        right: { x: (cropBox.tr.x + cropBox.br.x) / 2, y: (cropBox.tr.y + cropBox.br.y) / 2 },
    }), [cropBox]);

    const handleRotate = () => setUiRotation(prev => (prev + 90) % 360);
    const handleFlip = () => setUiFlipX(prev => !prev);
    const handleRecover = () => {
        setBrightness(0); setContrast(0); setExposure(0); setSharpness(0);
        setActiveTheme('Original'); setUiRotation(0); setUiFlipX(false);
        setFilteredUri(cleanCropUri.current); onUpdateUri(page.id, cleanCropUri.current);
    };

    const mountCropInterface = () => {
        setIsCropping(true);
        if (page.corners && page.corners.length === 8) {
            setCropBox({
                tl: { x: page.corners[0] * layout.width, y: page.corners[1] * layout.height },
                tr: { x: page.corners[2] * layout.width, y: page.corners[3] * layout.height },
                br: { x: page.corners[4] * layout.width, y: page.corners[5] * layout.height },
                bl: { x: page.corners[6] * layout.width, y: page.corners[7] * layout.height }
            });
        } else {
            const pad = 20;
            setCropBox({
                tl: { x: pad, y: pad }, tr: { x: layout.width - pad, y: pad },
                bl: { x: pad, y: layout.height - pad }, br: { x: layout.width - pad, y: layout.height - pad }
            });
        }
    };

    const executeCrop = () => {
        setIsProcessing(true);
        setTimeout(() => {
            Image.getSize(page.rawUri, async (imgW, imgH) => {
                const scaleX = imgW / layout.width;
                const scaleY = imgH / layout.height;
                const minX = Math.min(cropBox.tl.x, cropBox.bl.x) * scaleX;
                const minY = Math.min(cropBox.tl.y, cropBox.tr.y) * scaleY;
                const maxX = Math.max(cropBox.tr.x, cropBox.br.x) * scaleX;
                const maxY = Math.max(cropBox.bl.y, cropBox.br.y) * scaleY;

                const cropW = clamp(maxX - minX, 32, imgW);
                const cropH = clamp(maxY - minY, 32, imgH);
                const originX = clamp(minX, 0, imgW - cropW);
                const originY = clamp(minY, 0, imgH - cropH);

                const actions: ImageManipulator.Action[] = [{ 
                    crop: { originX: Math.round(originX), originY: Math.round(originY), width: Math.round(cropW), height: Math.round(cropH) } 
                }];
                if (uiRotation !== 0) actions.unshift({ rotate: uiRotation as any });
                if (uiFlipX) actions.unshift({ flip: ImageManipulator.FlipType.Horizontal });

                try {
                    const result = await ImageManipulator.manipulateAsync(page.rawUri, actions, { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG });
                    cleanCropUri.current = result.uri;

                    if (activeTheme !== 'Original') {
                        const themedCrop = await applyDocumentFilter(result.uri, activeTheme);
                        setFilteredUri(themedCrop); onUpdateUri(page.id, themedCrop);
                    } else {
                        setFilteredUri(result.uri); onUpdateUri(page.id, result.uri);
                    }
                    setUiRotation(0); setUiFlipX(false);
                } catch (e) { console.error(e); } finally { setIsProcessing(false); setIsCropping(false); }
            }, () => setIsProcessing(false));
        }, 16);
    };

    return (
        <View style={styles.container}>
            <View style={styles.canvasWrapper}>
                <View 
                    style={[
                        styles.documentFrame, 
                        { transform: [{ rotate: `${uiRotation}deg` }, { scaleX: uiFlipX ? -1 : 1 }, { scale: dynamicRotationScale }] }
                    ]}
                    onLayout={(e) => {
                        const { width, height } = e.nativeEvent.layout;
                        if (width > 0 && height > 0) setLayout({ width, height });
                    }}
                >
                    <Image source={{ uri: displayUri }} style={styles.image} resizeMode={isCropping ? "stretch" : "contain"} />

                    {isCropping && !isProcessing && (
                        <View style={StyleSheet.absoluteFill}>
                            <Svg height="100%" width="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
                                <Polygon points={`${cropBox.tl.x},${cropBox.tl.y} ${cropBox.tr.x},${cropBox.tr.y} ${cropBox.br.x},${cropBox.br.y} ${cropBox.bl.x},${cropBox.bl.y}`} fill="rgba(32, 138, 239, 0.08)" stroke={theme.primary} strokeWidth="2.5" />
                                <Path d={`M ${cropBox.tl.x + 24} ${cropBox.tl.y} L ${cropBox.tl.x} ${cropBox.tl.y} L ${cropBox.tl.x} ${cropBox.tl.y + 24}`} stroke={theme.primary} strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                                <Path d={`M ${cropBox.tr.x - 24} ${cropBox.tr.y} L ${cropBox.tr.x} ${cropBox.tr.y} L ${cropBox.tr.x} ${cropBox.tr.y + 24}`} stroke={theme.primary} strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                                <Path d={`M ${cropBox.bl.x + 24} ${cropBox.bl.y} L ${cropBox.bl.x} ${cropBox.bl.y} L ${cropBox.bl.x} ${cropBox.bl.y - 24}`} stroke={theme.primary} strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                                <Path d={`M ${cropBox.br.x - 24} ${cropBox.br.y} L ${cropBox.br.x} ${cropBox.br.y} L ${cropBox.br.x} ${cropBox.br.y - 24}`} stroke={theme.primary} strokeWidth="4.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                            </Svg>

                            <View {...responders.tl.panHandlers} style={[styles.cropCornerHitbox, { top: cropBox.tl.y - 24, left: cropBox.tl.x - 24 }]} />
                            <View {...responders.tr.panHandlers} style={[styles.cropCornerHitbox, { top: cropBox.tr.y - 24, left: cropBox.tr.x - 24 }]} />
                            <View {...responders.bl.panHandlers} style={[styles.cropCornerHitbox, { top: cropBox.bl.y - 24, left: cropBox.bl.x - 24 }]} />
                            <View {...responders.br.panHandlers} style={[styles.cropCornerHitbox, { top: cropBox.br.y - 24, left: cropBox.br.x - 24 }]} />

                            <View {...responders.top.panHandlers} style={[styles.sideHandleBar, styles.horizontalBar, { top: midpoints.top.y - 4, left: midpoints.top.x - 16, backgroundColor: theme.primary }]} />
                            <View {...responders.bottom.panHandlers} style={[styles.sideHandleBar, styles.horizontalBar, { top: midpoints.bottom.y - 4, left: midpoints.bottom.x - 16, backgroundColor: theme.primary }]} />
                            <View {...responders.left.panHandlers} style={[styles.sideHandleBar, styles.verticalBar, { top: midpoints.left.y - 16, left: midpoints.left.x - 4, backgroundColor: theme.primary }]} />
                            <View {...responders.right.panHandlers} style={[styles.sideHandleBar, styles.verticalBar, { top: midpoints.right.y - 16, left: midpoints.right.x - 4, backgroundColor: theme.primary }]} />
                        </View>
                    )}

                    {/* ✅ THE MAGNIFIER (LOUPE): Pops up dynamically when dragging handles */}
                    {isCropping && magnifier && (
                        <View style={[styles.loupeContainer, { left: clamp(magnifier.x - 60, 0, layout.width - 120), top: clamp(magnifier.y - 140, 0, layout.height - 120), borderColor: theme.primary }]}>
                            <Image 
                                source={{ uri: page.rawUri }} 
                                style={{
                                    position: 'absolute',
                                    width: layout.width * 2, height: layout.height * 2,
                                    left: -(magnifier.x * 2) + 60,
                                    top: -(magnifier.y * 2) + 60,
                                    resizeMode: 'stretch'
                                }} 
                            />
                            {/* Crosshairs inside magnifier */}
                            <View style={[styles.loupeCrosshair, { width: '100%', height: 2, top: 59, left: 0 }]} />
                            <View style={[styles.loupeCrosshair, { height: '100%', width: 2, left: 59, top: 0 }]} />
                        </View>
                    )}

                    {isProcessing && <View style={[StyleSheet.absoluteFill, styles.loaderBox]}><ActivityIndicator size="large" color={theme.primary} /></View>}
                </View>

                {/* ✅ ABSOLUTELY POSITIONED ACTIONS: Placed on top of the canvas to guarantee they never overflow */}
                {isCropping && (
                    <View style={styles.floatingCropActions}>
                        <TouchableScale style={[styles.floatingActionBtn, { backgroundColor: theme.surfaceVariant }]} onPress={() => setIsCropping(false)}>
                            <MaterialIcons name="close" size={22} color={theme.text} />
                            <Text style={[styles.floatingActionText, { color: theme.text }]}>Cancel</Text>
                        </TouchableScale>
                        <TouchableScale style={[styles.floatingActionBtn, { backgroundColor: theme.primary }]} onPress={executeCrop}>
                            <MaterialIcons name="check" size={22} color="#FFFFFF" />
                            <Text style={[styles.floatingActionText, { color: '#FFFFFF' }]}>Apply</Text>
                        </TouchableScale>
                    </View>
                )}
            </View>

            <View style={[styles.controlDeckWrapper, { opacity: isCropping ? 0 : 1 }]} pointerEvents={isCropping ? 'none' : 'auto'}>
                {activeSection && (
                    <View style={[styles.inlineOverflowDrawer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                        {activeSection === 'GEOMETRY' && (
                            <View style={styles.geometryToolsRow}>
                                <TouchableScale style={styles.actionToolButton} onPress={handleRotate}>
                                    <MaterialIcons name="rotate-90-degrees-ccw" size={24} color={theme.text} />
                                    <Text style={[styles.toolLabel, { color: theme.text }]}>Rotate</Text>
                                </TouchableScale>
                                <TouchableScale style={styles.actionToolButton} onPress={handleFlip}>
                                    <MaterialIcons name="flip" size={24} color={theme.text} />
                                    <Text style={[styles.toolLabel, { color: theme.text }]}>Flip</Text>
                                </TouchableScale>
                                <TouchableScale style={styles.actionToolButton} onPress={handleRecover}>
                                    <MaterialIcons name="restore" size={24} color={theme.error} />
                                    <Text style={[styles.toolLabel, { color: theme.error }]}>Recover</Text>
                                </TouchableScale>
                                <TouchableScale style={styles.actionToolButton} onPress={mountCropInterface}>
                                    <MaterialIcons name="crop" size={24} color={theme.primary} />
                                    <Text style={[styles.toolLabel, { color: theme.primary }]}>Crop</Text>
                                </TouchableScale>
                            </View>
                        )}
                        {activeSection === 'FILTERS' && <FiltersOptions activeFilter={activeTheme} onSelectFilter={handleThemeSelect} />}
                        {activeSection === 'ADJUST' && <AdjustOptions brightness={brightness} contrast={contrast} exposure={exposure} sharpness={sharpness} onBrightnessChange={setBrightness} onContrastChange={setContrast} onExposureChange={setExposure} onSharpnessChange={setSharpness} />}
                        {activeSection === 'CLEAN' && <View style={styles.emptyCenterPanel}><Text style={{ color: theme.textVariant }}>Clean utility options</Text></View>}
                        {activeSection === 'ANNOTATE' && <View style={styles.emptyCenterPanel}><Text style={{ color: theme.textVariant }}>Annotation utility options</Text></View>}
                    </View>
                )}

                <View style={[styles.editorMatrixDashboard, { backgroundColor: theme.surface }]}>
                    <ScrollView horizontal scrollEnabled={true} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.submenuScrollContent}>
                        {['GEOMETRY', 'FILTERS', 'ADJUST', 'CLEAN', 'ANNOTATE'].map(tab => (
                            <TouchableScale key={tab} style={[styles.pillSelectionOption, activeSection === tab && { backgroundColor: theme.primaryContainer }]} onPress={() => setActiveSection(prev => prev === tab ? null : (tab as ActiveEditorSubTab))}>
                                <MaterialIcons name={tab === 'GEOMETRY' ? 'transform' : tab === 'FILTERS' ? 'filter-b-and-w' : tab === 'ADJUST' ? 'tune' : tab === 'CLEAN' ? 'healing' : 'border-color'} size={18} color={activeSection === tab ? theme.primary : theme.text} />
                                <Text style={[styles.pillLabel, { color: activeSection === tab ? theme.primary : theme.text }]}>{tab.charAt(0) + tab.slice(1).toLowerCase()}</Text>
                            </TouchableScale>
                        ))}
                    </ScrollView>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'transparent' },
    canvasWrapper: { width: '100%', flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, position: 'relative' },
    documentFrame: { width: '100%', maxWidth: 400, aspectRatio: 1 / 1.414, position: 'relative', overflow: 'hidden', borderRadius: 8, backgroundColor: '#000' },
    image: { width: '100%', height: '100%' },
    loaderBox: { backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', zIndex: 60 },
    
    cropCornerHitbox: { position: 'absolute', width: 48, height: 48, backgroundColor: 'transparent', zIndex: 50 },
    sideHandleBar: { position: 'absolute', borderRadius: 99, zIndex: 45, elevation: 3 },
    horizontalBar: { width: 32, height: 8 },
    verticalBar: { width: 8, height: 32 },

    // ✅ MAGNIFIER LOUPE STYLES
    loupeContainer: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 3, backgroundColor: '#000', overflow: 'hidden', zIndex: 100, elevation: 12 },
    loupeCrosshair: { position: 'absolute', backgroundColor: 'rgba(32, 138, 239, 0.7)' },

    // ✅ FLOATING ACTIONS: Always visible, never squashed
    floatingCropActions: { position: 'absolute', bottom: 16, flexDirection: 'row', gap: 16, zIndex: 90 },
    floatingActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 99, elevation: 6 },
    floatingActionText: { fontSize: 15, fontWeight: '800' },

    controlDeckWrapper: { width: '100%', paddingHorizontal: 16, marginBottom: 16, gap: 12 },
    inlineOverflowDrawer: { width: '100%', borderRadius: 20, paddingVertical: 14, minHeight: 96, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, elevation: 2 },
    emptyCenterPanel: { alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
    editorMatrixDashboard: { width: '100%', borderRadius: 20, paddingVertical: 12, minHeight: 64, justifyContent: 'center', overflow: 'hidden' },
    submenuScrollContent: { paddingHorizontal: 16, gap: 12, flexDirection: 'row', alignItems: 'center' },
    pillSelectionOption: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99 },
    pillLabel: { fontSize: 12, fontWeight: '700' },
    geometryToolsRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', width: '100%' },
    actionToolButton: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, gap: 4 },
    toolLabel: { fontSize: 11, fontWeight: '700' }
});