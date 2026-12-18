import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { LinkChatImage } from '../../link/chatProtocol';
import { formatFileSize } from '../../chat/display';
import { useMediaDataUrl } from '../../chat/useMedia';
import { colors } from '../../theme';

function ImageTile({
  image,
  width,
  height,
  onPress,
}: {
  image: LinkChatImage;
  width: number;
  height: number;
  onPress: () => void;
}) {
  const { url, loading, failed } = useMediaDataUrl(image.rel);
  return (
    <Pressable
      onPress={url ? onPress : undefined}
      style={[styles.tile, { width, height }]}
      accessibilityRole={url ? 'imagebutton' : 'image'}
      accessibilityLabel={image.name}
    >
      {url ? (
        <Image source={{ uri: url }} style={styles.tileImage} resizeMode="cover" />
      ) : (
        <View style={styles.placeholder}>
          {loading ? (
            <>
              <ActivityIndicator size="small" color={colors.muted} />
              <Text style={styles.placeholderText}>加载图片…</Text>
            </>
          ) : (
            <Text style={styles.placeholderText}>{failed ? '图片无法显示' : '图片'}</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

function PreviewModal({ image, url, onClose }: { image: LinkChatImage | null; url: string; onClose: () => void }) {
  if (!image) return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.previewRoot}>
        <View style={styles.previewTop}>
          <Pressable onPress={onClose} style={styles.previewClose} hitSlop={10} accessibilityRole="button">
            <Text style={styles.previewCloseText}>关闭</Text>
          </Pressable>
          <Text style={styles.previewName} numberOfLines={1}>
            {image.name}
          </Text>
          <View style={styles.previewCloseSpacer} />
        </View>
        <Image source={{ uri: url }} style={styles.previewImage} resizeMode="contain" />
        <Text style={styles.previewMeta}>
          {formatFileSize(image.bytes)}
          {image.width && image.height ? ` · ${image.width}×${image.height}` : ''}
        </Text>
      </View>
    </Modal>
  );
}

export function MessageImages({ images }: { images?: LinkChatImage[] }) {
  const [preview, setPreview] = useState<LinkChatImage | null>(null);
  const previewData = useMediaDataUrl(preview?.rel);
  if (!images?.length) return null;
  const single = images.length === 1;
  return (
    <View style={[styles.grid, single && styles.gridSingle]}>
      {images.map((img, index) => {
        let width = 94;
        let height = 94;
        if (single) {
          const ratio = img.width && img.height ? img.width / img.height : 1;
          width = 196;
          height = Math.max(110, Math.min(240, Math.round(width / Math.max(0.55, Math.min(1.9, ratio)))));
        }
        return (
          <ImageTile
            key={img.id || `${img.name}-${index}`}
            image={img}
            width={width}
            height={height}
            onPress={() => setPreview(img)}
          />
        );
      })}
      <PreviewModal image={preview} url={previewData.url ?? ''} onClose={() => setPreview(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 5,
  },
  gridSingle: {
    marginTop: 6,
  },
  tile: {
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#E5E5E5',
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  placeholderText: {
    fontSize: 10.5,
    color: colors.muted,
    textAlign: 'center',
  },
  previewRoot: {
    flex: 1,
    backgroundColor: '#0B0B0B',
  },
  previewTop: {
    paddingTop: 46,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewClose: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  previewCloseText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  previewCloseSpacer: {
    width: 46,
  },
  previewName: {
    flex: 1,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  previewMeta: {
    textAlign: 'center',
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    paddingBottom: 34,
  },
});