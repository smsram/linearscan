import React from 'react';
import { Text, StyleSheet, ScrollView, ViewStyle } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { TouchableScale } from '../TouchableScale';
import { useTheme } from '../../context/ThemeContext';

interface GeometryOptionsProps {
    onRotate: () => void;
    onFlip: () => void;
    onCrop: () => void;
    onResize: () => void;
    containerStyle?: ViewStyle;
}

export const GeometryOptions = ({
    onRotate,
    onFlip,
    onCrop,
    onResize,
    containerStyle
}: GeometryOptionsProps) => {
    const { theme } = useTheme();

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.container, containerStyle]}
        >
            <TouchableScale style={styles.actionToolButton} onPress={onRotate}>
                <MaterialIcons name="rotate-90-degrees-ccw" size={24} color={theme.text} />
                <Text style={[styles.toolLabel, { color: theme.text }]}>Rotate</Text>
            </TouchableScale>

            <TouchableScale style={styles.actionToolButton} onPress={onFlip}>
                <MaterialIcons name="flip" size={24} color={theme.text} />
                <Text style={[styles.toolLabel, { color: theme.text }]}>Flip</Text>
            </TouchableScale>

            <TouchableScale style={styles.actionToolButton} onPress={onCrop}>
                <MaterialIcons name="crop" size={24} color={theme.primary} />
                <Text style={[styles.toolLabel, { color: theme.primary }]}>Crop</Text>
            </TouchableScale>

            <TouchableScale style={styles.actionToolButton} onPress={onResize}>
                <MaterialIcons name="aspect-ratio" size={24} color={theme.text} />
                <Text style={[styles.toolLabel, { color: theme.text }]}>Resize</Text>
            </TouchableScale>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 4,
        gap: 20 // Widened gap for touchability
    },
    actionToolButton: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
        gap: 6
    },
    toolLabel: {
        fontSize: 11,
        fontWeight: '700'
    }
});