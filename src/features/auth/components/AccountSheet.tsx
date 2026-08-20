import React from 'react';
import {Image, Modal, Text, TouchableOpacity, View} from 'react-native';

import {BlurBackdrop, PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {UserProfile} from '@/types';

interface AccountSheetProps {
  visible: boolean;
  profile: UserProfile;
  /** 지금까지 막은 광고 수. 이 앱이 무슨 일을 했는지 보여 주는 유일한 지표다. */
  adsBlocked: number;
  onClose(): void;
  /** 계정 전환 — 구글 로그인 화면을 연다. */
  onSwitchAccount(): void;
}

/**
 * 계정 정보 팝업.
 *
 * 전체 화면을 덮지 않는다. 재생 중인 화면이 뒤에 비쳐 보여야 "잠깐 들여다보는
 * 창"으로 읽히고, 닫으면 원래 자리로 돌아온다는 게 분명해진다.
 */
export const AccountSheet = ({
  visible,
  profile,
  adsBlocked,
  onClose,
  onSwitchAccount,
}: AccountSheetProps) => {
  const t = useTranslate();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      // 안드로이드 뒤로가기로도 닫힌다. 팝업이 열린 채 앱이 꺼지면 안 된다.
      onRequestClose={onClose}
      statusBarTranslucent>
      <View className="flex-1 items-center justify-center px-8">
        <BlurBackdrop onPress={onClose} />

        {/*
        카드 자체는 배경 누르기 영역 밖이다. 카드 안을 눌렀다고 닫히면 안 되므로
        BlurBackdrop 형제로 두고 위에 얹는다.
      */}
        <View className="w-full max-w-sm rounded-3xl bg-surface border border-border px-6 pt-8 pb-6 items-center">
          <View className="w-20 h-20 rounded-full bg-surfaceRaised overflow-hidden mb-4">
            {profile.avatarUrl ? (
              <Image
                source={{uri: profile.avatarUrl}}
                className="w-20 h-20"
                accessibilityIgnoresInvertColors
              />
            ) : null}
          </View>

          <Text
            className="text-content text-xl font-bold tracking-tight text-center"
            numberOfLines={2}>
            {profile.isLoggedIn ? profile.name || t('header.signedIn') : t('header.signInRequired')}
          </Text>

          <Text className="text-contentSubtle text-[13px] mt-1 text-center">
            {profile.isLoggedIn ? t('account.connected') : t('account.signInPrompt')}
          </Text>

          <View className="w-full h-px bg-border my-6" />

          <View className="w-full flex-row items-center justify-between">
            <Text className="text-contentMuted text-sm">{t('account.adsBlockedLabel')}</Text>
            <Text className="text-success text-sm font-bold tabular-nums">
              {t('account.adsBlockedValue', {count: adsBlocked})}
            </Text>
          </View>

          <View className="w-full mt-7 items-center">
            <PillButton
              label={profile.isLoggedIn ? t('account.switch') : t('common.signIn')}
              onPress={onSwitchAccount}
            />
          </View>

          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
            className="mt-5">
            <Text className="text-contentSubtle text-sm font-medium">{t('common.close')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
