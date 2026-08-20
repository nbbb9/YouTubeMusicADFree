import React from 'react';
import {useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {SwipeUpArea, TAB_BAR_HEIGHT} from '@/design';
import type {TrackState} from '@/types';

import {AlbumArt} from '../components/AlbumArt';
import {IdlePlayer} from '../components/IdlePlayer';
import {PlaybackControls} from '../components/PlaybackControls';
import {ProgressBar} from '../components/ProgressBar';
import {TrackHeadline} from '../components/TrackHeadline';

interface PlayerScreenProps {
  track: TrackState;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
  onSeek(seconds: number): void;
  /** 앨범아트·배경을 위로 밀면 재생목록을 연다. */
  onSwipeUp(): void;
  /** 아직 아무것도 틀지 않았을 때 보관함으로 보낸다. */
  onOpenLibrary(): void;
}

/** 세로 모드 커버 한 변(pt). 화면 폭이 아무리 넓어도 이보다 크게 두지 않는다. */
const PORTRAIT_ART_SIZE = 288;

/**
 * 재생 화면.
 *
 * 가로로 돌리면 좌우 분할로 바뀐다 —— 세로 스택을 그대로 눕히면 커버가
 * 화면 높이에 눌려 우표만 해지고 아래쪽 컨트롤은 탭바에 깔린다.
 *
 * 회전해도 재생은 끊기지 않는다. AndroidManifest 의 configChanges 에
 * orientation·screenSize 가 들어 있어 Activity 가 재생성되지 않고, 따라서
 * 소리를 내고 있는 WebView 도 살아남는다.
 */
export const PlayerScreen = (props: PlayerScreenProps) => {
  const {width, height} = useWindowDimensions();

  /*
   * 튼 적이 없으면 재생 화면을 그리지 않는다. 멈춰 있는 재생바와 아무 데도
   * 닿지 않는 버튼들을 보여 주는 대신, 다음에 할 일을 말해 주는 편이 낫다.
   */
  if (!props.track.videoId) {
    return <IdlePlayer onOpenLibrary={props.onOpenLibrary} />;
  }

  return width > height ? <LandscapeLayout {...props} /> : <PortraitLayout {...props} />;
};

const PortraitLayout = ({
  track,
  onToggle,
  onNext,
  onPrev,
  onSeek,
  onSwipeUp,
}: PlayerScreenProps) => (
  <View className="flex-1 items-center justify-center px-7">
    {/*
      위로 미는 동작은 커버와 그 위쪽 여백에서만 받는다. 재생바와 컨트롤은
      이 밖에 있어야 제스처가 버튼을 잡아먹지 않는다.
    */}
    <SwipeUpArea onSwipeUp={onSwipeUp} className="w-full items-center">
      <View className="mb-12" style={{width: PORTRAIT_ART_SIZE, height: PORTRAIT_ART_SIZE}}>
        <AlbumArt uri={track.coverUrl} isLoading={track.isLoading} />
      </View>
    </SwipeUpArea>

    {/*
      w-full 이 빠지면 안 된다. TrackHeadline 이 w-full 이라, 이 래퍼의 폭이
      내용에 따라 정해지면 되먹임 고리가 생긴다 —— 제목이 흐를 때 Text 에 측정한
      폭을 박고, 그게 래퍼를 넓히고, 다시 컨테이너 폭이 재측정되며 애니메이션이
      계속 재시작한다(제목이 초고속으로 떨리는 증상).
    */}
    <View className="w-full mb-10">
      <TrackHeadline track={track} />
    </View>

    <View className="w-full mb-12">
      <ProgressBar position={track.position} duration={track.duration} onSeek={onSeek} />
    </View>

    <PlaybackControls
      isPlaying={track.isPlaying}
      onToggle={onToggle}
      onNext={onNext}
      onPrev={onPrev}
    />
  </View>
);

/**
 * 좌: 커버 / 우: 제목·아티스트·재생바·컨트롤.
 *
 * 커버는 크기를 숫자로 박지 않는다. 세로 여백을 꽉 채우고 aspectRatio 로 정사각을
 * 유지하게 두면, 기기 높이나 노치가 달라도 알아서 맞는다.
 */
const LandscapeLayout = ({
  track,
  onToggle,
  onNext,
  onPrev,
  onSeek,
  onSwipeUp,
}: PlayerScreenProps) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-1 flex-row items-center gap-8 px-8 pt-2"
      style={{
        /* 탭바가 아래를 덮고 있다. 그만큼 비워 두지 않으면 커버가 그 밑으로 들어간다. */
        paddingBottom: insets.bottom + TAB_BAR_HEIGHT,
        /* 가로에서는 노치가 좌우로 온다. */
        paddingLeft: insets.left + 32,
        paddingRight: insets.right + 32,
      }}>
      <SwipeUpArea onSwipeUp={onSwipeUp} className="h-full aspect-square">
        <AlbumArt uri={track.coverUrl} isLoading={track.isLoading} />
      </SwipeUpArea>

      <View className="flex-1 justify-center">
        <TrackHeadline track={track} align="left" />

        <View className="w-full mt-8 mb-8">
          <ProgressBar position={track.position} duration={track.duration} onSeek={onSeek} />
        </View>

        {/* 컨트롤만 가운데로. 제목·재생바는 왼쪽 정렬을 유지한다. */}
        <View className="w-full items-center">
          <PlaybackControls
            isPlaying={track.isPlaying}
            onToggle={onToggle}
            onNext={onNext}
            onPrev={onPrev}
          />
        </View>
      </View>
    </View>
  );
};
