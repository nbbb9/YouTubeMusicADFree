import React from 'react';
import {ActivityIndicator, Image, StyleSheet, Text, View} from 'react-native';

import {useTheme} from '@/design';

interface AlbumArtProps {
  uri: string;
  /** 곡을 고른 뒤 소리가 나기 전까지. 커버 위에 진행 표시를 덮는다. */
  isLoading?: boolean;
}

/**
 * 커버 이미지.
 *
 * 크기는 부모가 정한다. 세로는 정사각 288pt 를 박아 두고, 가로 모드는 화면 높이에
 * 맞춰 늘어나야 해서 이쪽에 숫자를 가둬 두면 두 레이아웃 중 하나가 반드시 어긋난다.
 * 커버가 없을 때도 같은 자리를 차지하므로 도착하는 순간 화면이 흔들리지 않는다.
 */
export const AlbumArt = ({uri, isLoading = false}: AlbumArtProps) => {
  const {colors} = useTheme();

  return (
    <View className="w-full h-full rounded-art bg-surface overflow-hidden">
      {uri ? (
        <Image
          source={{uri}}
          className="w-full h-full"
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="text-contentFaint font-bold">Album Art</Text>
        </View>
      )}

      {/*
        커버를 지우지 않고 그 위에 덮는다. 다음 곡을 고르는 순간 화면이
        빈 사각형으로 돌아가면 오히려 뭔가 잘못된 것처럼 보인다.
      */}
      {isLoading ? (
        <View style={styles.scrim} className="items-center justify-center">
          {/* 스크림은 두 테마에서 모두 어둡다. accent 는 라이트에서 검정이라 안 보인다. */}
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  scrim: {position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.45)'},
});
