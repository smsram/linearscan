import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface ConfirmDialogProps {
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel: () => void;
}

export const ConfirmDialog = ({ visible, title, message, confirmText = "Proceed", cancelText = "Cancel", onConfirm, onCancel }: ConfirmDialogProps) => {
    const { theme } = useTheme();

    return (
        <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
            <View style={styles.overlay}>
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={[styles.iconRing, { backgroundColor: theme.error + '15' }]}>
                        <MaterialIcons name="warning" size={28} color={theme.error} />
                    </View>
                    <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
                    <Text style={[styles.message, { color: theme.textVariant }]}>{message}</Text>

                    <View style={styles.actionRow}>
                        <Pressable style={({ pressed }) => [styles.btn, { backgroundColor: theme.surfaceVariant, opacity: pressed ? 0.7 : 1 }]} onPress={onCancel}>
                            <Text style={[styles.btnText, { color: theme.text }]}>{cancelText}</Text>
                        </Pressable>
                        <Pressable style={({ pressed }) => [styles.btn, { backgroundColor: theme.error, opacity: pressed ? 0.7 : 1 }]} onPress={onConfirm}>
                            <Text style={[styles.btnText, { color: '#ffffff' }]}>{confirmText}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.66)', justifyContent: 'center', alignItems: 'center', padding: 24 },
    card: { width: '100%', maxWidth: 340, borderRadius: 24, padding: 24, borderWidth: 1, alignItems: 'center', elevation: 12 },
    iconRing: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
    title: { fontSize: 19, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
    message: { fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 20, marginBottom: 24 },
    actionRow: { flexDirection: 'row', gap: 12, width: '100%' },
    btn: { flex: 1, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    btnText: { fontSize: 15, fontWeight: '700' }
});