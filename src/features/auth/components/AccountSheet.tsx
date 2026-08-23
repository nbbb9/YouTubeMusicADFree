import React from 'react';
import {Image, Modal, Pressable, ScrollView, Text, TouchableOpacity, View} from 'react-native';

import {BlurBackdrop, PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {AccountOption, UserProfile} from '@/types';

interface AccountSheetProps {
  visible: boolean;
  profile: UserProfile;
  /** 지금까지 막은 광고 수. 이 앱이 무슨 일을 했는지 보여 주는 유일한 지표다. */
  adsBlocked: number;
  onClose(): void;
  /**
   * 이 기기에 로그인된 계정들. 둘 이상일 때만 목록으로 보여 준다 ——
   * 하나뿐이면 위쪽 헤더와 같은 말을 반복할 뿐이다.
   */
  accounts: AccountOption[];
  /** 구글 계정 선택 화면을 연다(새 계정을 더하는 유일한 길). */
  onSwitchAccount(): void;
  /** 목록에서 고른 계정으로 바꾼다. 구글 화면을 거치지 않는다. */
  onSelectAccount(account: AccountOption): void;
  /**
   * 로그아웃.
   *
   * 되돌릴 수 없는 동작이라 확인은 바깥(AppShell)에서 받는다. 이 시트는
   * "눌렸다"만 알리고 무슨 일이 벌어질지는 모른다.
   */
  onSignOut(): void;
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
  accounts,
  onClose,
  onSwitchAccount,
  onSelectAccount,
  onSignOut,
}: AccountSheetProps) => {
  const t = useTranslate();
  const hasChoice = accounts.length > 1;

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

          {hasChoice ? (
            <View className="w-full mt-6">
              <Text className="text-contentMuted text-xs font-bold uppercase tracking-wider mb-1">
                {t('account.section')}
              </Text>
              {/* 계정이 많아도 카드가 화면을 넘지 않게 한다. */}
              <ScrollView className="max-h-56" showsVerticalScrollIndicator={false}>
                {accounts.map(account => (
                  <AccountRow
                    key={account.signinUrl}
                    account={account}
                    onSelect={onSelectAccount}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          <View className="w-full mt-7 items-center">
            <PillButton
              label={
                !profile.isLoggedIn
                  ? t('common.signIn')
                  : hasChoice
                  ? t('account.add')
                  : t('account.switch')
              }
              onPress={onSwitchAccount}
            />
          </View>

          {/* 로그아웃은 로그인 상태에서만. 지울 세션이 없으면 보여 줄 이유도 없다. */}
          {profile.isLoggedIn ? (
            <TouchableOpacity
              onPress={onSignOut}
              accessibilityRole="button"
              accessibilityLabel={t('account.signOut')}
              hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
              className="mt-4">
              <Text className="text-brand text-sm font-semibold">{t('account.signOut')}</Text>
            </TouchableOpacity>
          ) : null}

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

/**
 * 계정 한 줄.
 *
 * 지금 쓰는 계정도 목록에 남긴다. 빠지면 "내가 누구로 듣고 있더라"를 확인할
 * 자리가 사라진다. 대신 눌리지 않게 해서 헛수고를 막는다.
 */
const AccountRow = ({
  account,
  onSelect,
}: {
  account: AccountOption;
  onSelect(account: AccountOption): void;
}) => {
  const t = useTranslate();

  return (
    <Pressable
      onPress={() => onSelect(account)}
      disabled={account.isSelected}
      accessibilityRole="button"
      accessibilityState={{selected: account.isSelected, disabled: account.isSelected}}
      accessibilityLabel={
        account.isSelected ? account.name : t('account.switchTo', {name: account.name})
      }
      style={({pressed}) => (pressed ? {opacity: 0.6} : undefined)}
      className="flex-row items-center py-2.5">
      <View className="w-9 h-9 rounded-full bg-surfaceRaised overflow-hidden">
        {account.photoUrl ? (
          <Image
            source={{uri: account.photoUrl}}
            className="w-9 h-9"
            accessibilityIgnoresInvertColors
          />
        ) : null}
      </View>

      <Text
        className={`flex-1 ml-3 text-[15px] ${
          account.isSelected ? 'text-content font-semibold' : 'text-contentMuted'
        }`}
        numberOfLines={1}>
        {account.name}
      </Text>

      {account.isSelected ? (
        <Text className="text-contentFaint text-xs">{t('account.current')}</Text>
      ) : null}
    </Pressable>
  );
};
