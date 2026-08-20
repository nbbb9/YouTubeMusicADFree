import React from 'react';
import {Image, Text, TouchableOpacity, View} from 'react-native';

import {PillButton, SleepIcon, ThemeIcon, useTheme} from '@/design';
import type {UserProfile} from '@/types';

interface AppHeaderProps {
  profile: UserProfile;
  adsBlocked: number;
  /** 계정 정보 팝업을 연다(로그인 상태에서만 쓰인다). */
  onProfilePress(): void;
  /** 로그아웃 상태에서 곧바로 구글 로그인으로 간다. */
  onSignInPress(): void;
  /** 잠자기 모드 설정을 연다. */
  onSleepPress(): void;
  /** 타이머가 돌고 있으면 아이콘을 강조한다. */
  isSleepTimerRunning: boolean;
}

export const AppHeader = ({
  profile,
  adsBlocked,
  onProfilePress,
  onSignInPress,
  onSleepPress,
  isSleepTimerRunning,
}: AppHeaderProps) => {
  const {colors, isDark, toggle} = useTheme();

  /*
   * 이름은 계정 메뉴에서 받아온다. 아직 도착하지 않았으면 이름 자리에
   * 가짜 문구를 넣지 않고 "로그인됨"으로 둔다 —— 잘못된 이름을 보여 주는 것보다 낫다.
   */
  const label = profile.isLoggedIn ? profile.name || '로그인됨' : '로그인이 필요합니다';

  const identity = (
    <>
      {profile.isLoggedIn ? (
        /*
         * 사진이 아직 안 왔을 때도 같은 크기의 자리를 잡아 둔다.
         * 그래야 사진이 도착하는 순간 옆의 이름이 밀리지 않는다.
         */
        <View className="w-9 h-9 rounded-full mr-3 bg-surfaceRaised overflow-hidden">
          {profile.avatarUrl ? (
            <Image
              source={{uri: profile.avatarUrl}}
              className="w-9 h-9"
              accessibilityIgnoresInvertColors
            />
          ) : null}
        </View>
      ) : null}

      <View className="flex-1">
        <Text className="text-content text-lg font-bold tracking-tight" numberOfLines={1}>
          {label}
        </Text>
        {adsBlocked > 0 ? (
          <Text className="text-success text-xs mt-0.5 font-medium">
            광고 {adsBlocked}건 차단됨
          </Text>
        ) : null}
      </View>
    </>
  );

  return (
    <View className="flex-row items-center px-5 pt-1 pb-5">
      {/*
        로그인 상태에서만 누를 수 있게 한다. 로그아웃 상태에는 보여 줄 계정 정보가
        없으므로 오른쪽 '로그인' 버튼이 할 일을 대신 가져가면 안 된다.
      */}
      {profile.isLoggedIn ? (
        <TouchableOpacity
          onPress={onProfilePress}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="계정 정보"
          className="flex-row items-center flex-1 mr-3">
          {identity}
        </TouchableOpacity>
      ) : (
        <View className="flex-row items-center flex-1 mr-3">{identity}</View>
      )}

      {/* 잠자기 모드. 테마 버튼 바로 왼쪽. */}
      <TouchableOpacity
        onPress={onSleepPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="잠자기 모드"
        accessibilityState={{selected: isSleepTimerRunning}}
        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        className={`w-10 h-10 mr-2 rounded-full items-center justify-center ${
          isSleepTimerRunning ? 'bg-brand' : 'bg-surface'
        }`}>
        <SleepIcon color={isSleepTimerRunning ? colors.onAccent : colors.contentMuted} />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={toggle}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}
        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        className="w-10 h-10 rounded-full bg-surface items-center justify-center">
        <ThemeIcon
          isDark={isDark}
          color={colors.contentMuted}
          // 초승달의 파인 부분을 버튼 배경과 같은 색으로 메운다.
          backgroundColor={colors.surface}
        />
      </TouchableOpacity>

      {/* 로그인한 뒤에는 '계정 전환'이 계정 정보 팝업 안으로 들어간다. */}
      {profile.isLoggedIn ? null : (
        <View className="ml-2">
          <PillButton label="로그인" onPress={onSignInPress} />
        </View>
      )}
    </View>
  );
};
