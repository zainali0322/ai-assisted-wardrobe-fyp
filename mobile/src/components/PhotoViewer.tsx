// Full-screen black viewer with pinch / double-tap zoom.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomableImage } from '@/components/ZoomableImage';

type Props = { uri: string; visible: boolean; onClose: () => void };

export function PhotoViewer({ uri, visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ w: 0, h: 0 });

  return (
    <Modal visible={visible} animationType="fade" transparent statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={[styles.backdrop, { paddingBottom: insets.bottom }]}>
        <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.hint}>Pinch or double-tap to zoom</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
        <View
          style={styles.stage}
          onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {size.w > 0 ? <ZoomableImage uri={uri} width={size.w} height={size.h} /> : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  close: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  closeText: { color: '#fff', fontWeight: '600' },
  stage: { flex: 1, overflow: 'hidden' },
});