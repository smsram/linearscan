import React from 'react';
import { Text, StyleSheet, ScrollView } from 'react-native';
import { TouchableScale } from '../TouchableScale';
import { useTheme } from '../../context/ThemeContext';

export type ScanFilter = 'Original' | 'Magic Color' | 'B&W' | 'Grayscale' | 'Whiteboard' | 'Light Text';

interface FiltersOptionsProps {
    activeFilter: ScanFilter;
    onSelectFilter: (filter: ScanFilter) => void;
}

const FILTERS: ScanFilter[] = ['Original', 'Magic Color', 'B&W', 'Grayscale', 'Whiteboard', 'Light Text'];

export const FiltersOptions = ({ activeFilter, onSelectFilter }: FiltersOptionsProps) => {
    const { theme } = useTheme();

    return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.container}>
            {FILTERS.map((filter) => {
                const active = activeFilter === filter;
                return (
                    <TouchableScale
                        key={filter}
                        style={[
                            styles.chip,
                            { backgroundColor: active ? theme.primary : theme.surfaceVariant }
                        ]}
                        onPress={() => onSelectFilter(filter)}
                    >
                        <Text style={[styles.label, { color: active ? '#ffffff' : theme.text }]}>
                            {filter}
                        </Text>
                    </TouchableScale>
                );
            })}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
    chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 14, minWidth: 72, alignItems: 'center', justifyContent: 'center' },
    label: { fontSize: 13, fontWeight: '700' }
});