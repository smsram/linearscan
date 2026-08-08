import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

interface AdjustOptionsProps {
    brightness: number;
    contrast: number;
    exposure: number;
    sharpness: number;
    onBrightnessChange: (value: number) => void;
    onContrastChange: (value: number) => void;
    onExposureChange: (value: number) => void;
    onSharpnessChange: (value: number) => void;
}

type RowProps = {
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function AdjustRow({ label, value, min, max, step, onChange }: RowProps) {
    const { theme } = useTheme();

    return (
        <View style={styles.rowCard}>
            <View style={styles.rowHeader}>
                <Text style={[styles.rowLabel, { color: theme.text }]}>{label}</Text>
                <Text style={[styles.rowValue, { color: theme.textVariant }]}>{value}</Text>
            </View>

            <View style={styles.buttonRow}>
                <Pressable
                    style={({ pressed }) => [
                        styles.stepBtn,
                        { backgroundColor: theme.primaryContainer, opacity: pressed ? 0.75 : 1 }
                    ]}
                    onPress={() => onChange(clamp(value - step, min, max))}
                >
                    <Text style={[styles.stepText, { color: theme.primary }]}>−</Text>
                </Pressable>

                <View style={[styles.valuePill, { backgroundColor: theme.surfaceVariant }]}>
                    <Text style={[styles.valuePillText, { color: theme.text }]}>{value}</Text>
                </View>

                <Pressable
                    style={({ pressed }) => [
                        styles.stepBtn,
                        { backgroundColor: theme.primaryContainer, opacity: pressed ? 0.75 : 1 }
                    ]}
                    onPress={() => onChange(clamp(value + step, min, max))}
                >
                    <Text style={[styles.stepText, { color: theme.primary }]}>+</Text>
                </Pressable>

                <Pressable
                    style={({ pressed }) => [
                        styles.resetBtn,
                        { backgroundColor: theme.surfaceVariant, opacity: pressed ? 0.75 : 1 }
                    ]}
                    onPress={() => onChange(0)}
                >
                    <Text style={[styles.resetText, { color: theme.text }]}>Reset</Text>
                </Pressable>
            </View>
        </View>
    );
}

export const AdjustOptions = ({
    brightness,
    contrast,
    exposure,
    sharpness,
    onBrightnessChange,
    onContrastChange,
    onExposureChange,
    onSharpnessChange
}: AdjustOptionsProps) => {
    return (
        <View style={styles.container}>
            <AdjustRow label="Brightness" value={brightness} min={-100} max={100} step={5} onChange={onBrightnessChange} />
            <AdjustRow label="Contrast" value={contrast} min={-100} max={100} step={5} onChange={onContrastChange} />
            <AdjustRow label="Exposure" value={exposure} min={-100} max={100} step={5} onChange={onExposureChange} />
            <AdjustRow label="Sharpness" value={sharpness} min={-100} max={100} step={5} onChange={onSharpnessChange} />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingTop: 6,
        paddingBottom: 6,
        gap: 10
    },
    rowCard: {
        gap: 8
    },
    rowHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between'
    },
    rowLabel: {
        fontSize: 13,
        fontWeight: '700'
    },
    rowValue: {
        fontSize: 12,
        fontWeight: '700'
    },
    buttonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    stepBtn: {
        width: 38,
        height: 38,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    stepText: {
        fontSize: 22,
        fontWeight: '800',
        marginTop: -2
    },
    valuePill: {
        minWidth: 62,
        height: 38,
        paddingHorizontal: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    valuePillText: {
        fontSize: 13,
        fontWeight: '700'
    },
    resetBtn: {
        height: 38,
        paddingHorizontal: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    resetText: {
        fontSize: 12,
        fontWeight: '700'
    }
});