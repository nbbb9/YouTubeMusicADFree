import React from 'react';
import {Image, Text, TouchableOpacity, View} from 'react-native';

import {PillButton, useTheme} from '@/design';
import type {UserProfile} from '@/types';

interface AppHeaderProps {
  profile: UserProfile;
  adsBlocked: number;
  onSignInPress(): void;
}

export const AppHeader = ({profile, adsBlocked, onSignInPress}: AppHeaderProps) => {
  const {isDark, toggle} = useTheme();

  /*
   * 이름은 계정 메뉴에서 받아온다. 아직 도착하지 않았으면 이름 자리에
   * 가짜 문구를 넣지 않고 "로그인됨"으로 둔다 — 잘못된 이름을 보여 주는 것보다 낫다.
   */
  const label = profile.isLoggedIn ? profile.name || '로그인됨' : '로그인이 필요합니다';

  return (
    <View className="flex-row justify-between items-center px-5 pt-2 pb-4">
      <View className="flex-row items-center flex-1 mr-3">
        {profile.isLoggedIn ? (
          /*
           * 사진이 아직 안 왔을 때도 같은 크기의 자리를 잡아 둔다.
           * 그래야 사진이 도착하는 순간 옆의 이름이 밀리지 않는다.
           */
          <View className="w-10 h-10 rounded-full mr-3 bg-surface overflow-hidden">
            {profile.avatarUrl ? (
              <Image
                source={{uri: profile.avatarUrl}}
                className="w-10 h-10"
                accessibilityIgnoresInvertColors
              />
            ) : null}
          </View>
        ) : null}

        <View className="flex-1">
          <Text className="text-content text-xl font-bold" numberOfLines={1}>
            {label}
          </Text>
          {adsBlocked > 0 ? (
            <Text className="text-success text-xs mt-0.5">광고 {adsBlocked}건 차단됨</Text>
          ) : null}
        </View>
      </View>

      <TouchableOpacity
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}
        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        className="w-10 h-10 mr-2 rounded-full bg-surface items-center justify-center">
        <Text className="text-base">{isDark ? '☀️' : '🌙'}</Text>
      </TouchableOpacity>

      <PillButton label={profile.isLoggedIn ? '계정 전환' : '로그인'} onPress={onSignInPress} />
    </View>
  );
};
