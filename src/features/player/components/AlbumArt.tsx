import React from 'react';
import {Image, Text, View} from 'react-native';

interface AlbumArtProps {
  uri: string;
}

/** 커버가 없을 때도 레이아웃이 흔들리지 않도록 같은 크기의 자리를 유지한다. */
export const AlbumArt = ({uri}: AlbumArtProps) => {
  if (!uri) {
    return (
      <View className="w-64 h-64 rounded-art bg-surface items-center justify-center">
        <Text className="text-contentFaint font-bold">Album Art</Text>
      </View>
    );
  }

  return (
    <Image
      source={{uri}}
      className="w-64 h-64 rounded-art bg-surface"
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  );
};
