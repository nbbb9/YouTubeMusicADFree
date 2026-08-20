import React from 'react';
import {ActivityIndicator, Text, View} from 'react-native';

import {useTheme} from '@/design';
import {useTranslate} from '@/i18n';

interface LibraryEmptyStateProps {
  isLoading: boolean;
  isLoggedIn: boolean;
}

export const LibraryEmptyState = ({isLoading, isLoggedIn}: LibraryEmptyStateProps) => {
  const t = useTranslate();
  const {colors} = useTheme();

  if (isLoading) {
    return (
      <View className="items-center py-16">
        <ActivityIndicator color={colors.content} />
        <Text className="text-contentSubtle mt-4">{t('library.loading')}</Text>
      </View>
    );
  }

  return (
    <View className="items-center py-16 px-6">
      <Text className="text-contentSubtle text-center">
        {isLoggedIn ? t('library.empty') : t('library.signInHint')}
      </Text>
    </View>
  );
};
