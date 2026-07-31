import React from 'react';
import {ActivityIndicator, Text, View} from 'react-native';

import {useTheme} from '@/design';

interface LibraryEmptyStateProps {
  isLoading: boolean;
  isLoggedIn: boolean;
}

export const LibraryEmptyState = ({isLoading, isLoggedIn}: LibraryEmptyStateProps) => {
  const {colors} = useTheme();

  if (isLoading) {
    return (
      <View className="items-center py-16">
        <ActivityIndicator color={colors.content} />
        <Text className="text-contentSubtle mt-4">보관함을 불러오는 중…</Text>
      </View>
    );
  }

  return (
    <View className="items-center py-16 px-6">
      <Text className="text-contentSubtle text-center">
        {isLoggedIn
          ? '재생목록이 없습니다.\n당겨서 새로고침해 보세요.'
          : '로그인하면 내 재생목록이 표시됩니다.'}
      </Text>
    </View>
  );
};
