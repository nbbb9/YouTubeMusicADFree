import React from 'react';
import {Image, Text, View} from 'react-native';

import {PillButton} from '@/design';
import type {UserProfile} from '@/types';

interface AppHeaderProps {
  profile: UserProfile;
  adsBlocked: number;
  onSignInPress(): void;
}

export const AppHeader = ({profile, adsBlocked, onSignInPress}: AppHeaderProps) => (
  <View className="flex-row justify-between items-center px-5 py-3">
    <View className="flex-row items-center flex-1 mr-3">
      {profile.avatarUrl ? (
        <Image
          source={{uri: profile.avatarUrl}}
          className="w-9 h-9 rounded-full mr-3 bg-surfaceRaised"
          accessibilityIgnoresInvertColors
        />
      ) : null}

      <View className="flex-1">
        <Text className="text-content font-semibold" numberOfLines={1}>
          {profile.isLoggedIn ? `${profile.name}님` : '로그인이 필요합니다'}
        </Text>
        {adsBlocked > 0 ? (
          <Text className="text-success text-xs mt-0.5">광고 {adsBlocked}건 차단됨</Text>
        ) : null}
      </View>
    </View>

    <PillButton
      label={profile.isLoggedIn ? '계정 전환' : '로그인'}
      onPress={onSignInPress}
    />
  </View>
);
