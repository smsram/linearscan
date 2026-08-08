import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Dimensions, PermissionsAndroid, Platform } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, useSharedValue, Easing } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { DocScannerView } from '../../../modules/doc-scanner'; 

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ScannerViewProps {
    activeTab: string;
    flash: 'on' | 'off' | 'auto';
    isAutoMode: boolean;
    onAutoDetect: () => void;
    // ✅ Fully updated to mirror the native Map output layout exactly
    controllerRef: React.MutableRefObject<{ takePhoto: () => Promise<{ rawUri: string, croppedUri: string, corners: number[] } | null> } | null>;
}

export const ScannerView = ({
    activeTab,
    flash,
    isAutoMode,
    onAutoDetect,
    controllerRef,
}: ScannerViewProps) => {
    const cameraRef = useRef<any>(null);
    const [hasPermission, setHasPermission] = useState(false);

    const frameWidth  = useSharedValue(SCREEN_WIDTH * 0.85);
    const frameHeight = useSharedValue(SCREEN_HEIGHT * 0.52);

    useEffect(() => {
        const requestCameraPermission = async () => {
            if (Platform.OS === 'android') {
                const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
                setHasPermission(granted === PermissionsAndroid.RESULTS.GRANTED);
            } else {
                setHasPermission(true);
            }
        };
        requestCameraPermission();
    }, []);

    useEffect(() => {
        const maxW = SCREEN_WIDTH  - 32;
        const maxH = SCREEN_HEIGHT * 0.54;
        const rawW =
            activeTab === 'ID CARD'  ? SCREEN_WIDTH * 0.78 :
            activeTab === 'PASSPORT' ? SCREEN_WIDTH * 0.82 :
            activeTab === 'BOOK'     ? SCREEN_WIDTH * 0.88 :
            SCREEN_WIDTH * 0.85;
        const rawH =
            activeTab === 'ID CARD'  ? 180 :
            activeTab === 'PASSPORT' ? 260 :
            activeTab === 'BOOK'     ? SCREEN_HEIGHT * 0.42 :
            SCREEN_HEIGHT * 0.48;
        frameWidth.value = withTiming(Math.min(rawW, maxW), { duration: 240, easing: Easing.out(Easing.quad) });
        frameHeight.value = withTiming(Math.min(rawH, maxH), { duration: 240, easing: Easing.out(Easing.quad) });
    }, [activeTab, frameWidth, frameHeight]);

    const animatedBoxStyle = useAnimatedStyle(() => ({
        width:  frameWidth.value,
        height: frameHeight.value,
    }));

    useEffect(() => {
        controllerRef.current = {
            takePhoto: async () => {
                try {
                    if (cameraRef.current) {
                        return await cameraRef.current.takePhotoAsync();
                    }
                    return null;
                } catch (err) {
                    console.error('📸 Capture Exception:', err);
                    return null;
                }
            },
        };
        return () => { controllerRef.current = null; };
    }, [controllerRef]);

    if (!hasPermission) {
        return <View style={styles.container} />;
    }

    return (
        <View style={styles.container}>
            <DocScannerView 
                ref={cameraRef}
                style={StyleSheet.absoluteFill} 
                flashMode={flash}
                isAutoMode={isAutoMode}
                onAutoCapture={() => {
                    if (isAutoMode) onAutoDetect();
                }}
            />

            <View style={styles.sizerWrap} pointerEvents="none">
                <Animated.View style={animatedBoxStyle} />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    sizerWrap: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
});