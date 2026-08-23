/**
 * 화면에 나오는 모든 문구.
 *
 * 한국어 사전이 곧 열쇠 목록이다(MessageKey). 영어·일본어 사전은 Messages 타입을
 * 만족해야 하므로, 한 줄을 새로 넣고 번역을 빠뜨리면 컴파일이 막힌다 ——
 * 앱을 켠 뒤에야 빈 칸을 발견하는 일이 없다.
 *
 * 값 안의 {이름} 은 t() 가 채운다. 세로줄(|)이 있으면 앞이 단수, 뒤가 복수이며
 * count 값으로 고른다. 한국어·일본어에는 형이 하나뿐이라 세로줄을 쓰지 않는다.
 */
export const ko = {
  'tab.player': '플레이어',
  'tab.library': '보관함',
  'tab.settings': '설정',

  'common.signIn': '로그인',
  'common.close': '닫기',
  'common.confirm': '확인',
  'common.edit': '편집',
  'common.start': '시작',
  'common.stop': '중지',

  'header.signedIn': '로그인됨',
  'header.signInRequired': '로그인이 필요합니다',
  'header.adsBlocked': '광고 {count}건 차단됨',
  'header.account': '계정 정보',
  'header.sleep': '잠자기 모드',

  'account.switch': '계정 전환',
  'account.signOut': '로그아웃',
  'account.section': '계정',
  'account.add': '계정 추가',
  'account.current': '사용 중',
  'account.switchTo': '{name} 계정으로 전환',
  'account.signOutTitle': '로그아웃할까요?',
  'account.signOutBody':
    '이 기기에서 계정 정보를 지웁니다. 다시 들으려면 구글 로그인을 처음부터 해야 합니다.',
  'common.cancel': '취소',
  'account.connected': '구글 계정으로 연결되어 있습니다',
  'account.signInPrompt': '보관함을 보려면 로그인하세요',
  'account.adsBlockedLabel': '차단한 광고',
  'account.adsBlockedValue': '{count}건',
  'account.signInTitle': '구글 로그인',
  'splash.checking': '세션을 확인하는 중…',
  'signIn.headline': '로그인하고 시작하기',
  'signIn.body': '내 재생목록을 불러오려면 구글 계정이 필요합니다.',
  'signIn.action': '구글 로그인으로 이동',

  'library.loading': '보관함을 불러오는 중…',
  'library.empty': '재생목록이 없습니다.\n당겨서 새로고침해 보세요.',
  'library.signInHint': '로그인하면 내 재생목록이 표시됩니다.',
  'library.editVisibility': '보관함에 표시할 목록 편집',
  'library.editVisibilityButton': '표시할 목록 편집',
  'library.title': '내 보관함',
  'library.openPlaylist': '{title} 곡 목록 열기',
  'library.playPlaylist': '{title} 재생',

  'playlist.loadingTracks': '곡을 불러오는 중…',
  'playlist.loadFailed': '곡을 불러오지 못했습니다.\n({error})',
  'playlist.noTracks': '곡이 없습니다.',
  'playlist.back': '보관함으로 돌아가기',
  'playlist.trackCount': '{count}곡',
  'playlist.playAll': '전체 재생',
  'playlist.playTrack': '{title} 재생',

  'player.open': '플레이어 열기',
  'player.preparing': '재생 준비 중…',
  'player.prev': '이전 곡',
  'player.next': '다음 곡',
  'player.pause': '일시정지',
  'player.play': '재생',
  'player.seek': '재생 위치',
  'player.nothingTitle': '재생 중인 곡이 없습니다',
  'player.nothingHint': '보관함에서 목록을 골라 재생해 보세요',
  'player.openLibrary': '보관함 열기',

  'queue.title': '재생 목록',
  'queue.empty': '재생 목록이 아직 없습니다.\n보관함에서 목록을 골라 재생해 보세요.',

  'visibility.title': '보관함에 표시할 목록',
  'visibility.editingHint': '켜 둔 목록만 보관함에 표시됩니다',
  'visibility.summary': '전체 {total}개 · 숨김 {hidden}개',
  'visibility.toggle': '{title} 보관함에 표시',

  'sleep.title': '잠자기 모드',
  'sleep.playlistSection': '재생할 목록',
  'sleep.noPlaylists': '보관함을 먼저 불러오세요.',
  'sleep.durationSection': '재생 시간',
  'sleep.endingSection': '끝맺음',
  'sleep.hoursLabel': '시간',
  'sleep.minutesLabel': '분',
  'sleep.hoursValue': '{count}시간',
  'sleep.minutesValue': '{count}분',
  'sleep.durationHM': '{hours}시간 {minutes}분',
  'sleep.decrease': '{label} 줄이기',
  'sleep.increase': '{label} 늘리기',
  'sleep.fadeTitle': '서서히 소리 줄이기',
  'sleep.fadeOn': '끝나기 전 마지막 구간에서 음량을 천천히 낮춥니다',
  'sleep.fadeOff': '{count}분 이상일 때만 쓸 수 있습니다',
  'sleep.waiting': '소리가 나기 시작하면 셉니다',
  'sleep.idle': '정해진 시간이 지나면 재생만 멈춥니다',
  'sleep.running': '{time} 뒤에 멈춥니다',
  'sleep.fading': ' · 소리 줄이는 중',

  'settings.title': '설정',
  'settings.appearance': '화면',
  'settings.theme': '색 테마',
  'settings.mode': '밝기',
  'settings.mode.light': '밝게',
  'settings.mode.dark': '어둡게',
  'settings.mode.system': '기기 설정',
  'settings.theme.classic': '클래식',
  'settings.theme.aurora': '오로라',
  'settings.language': '언어',
  'settings.language.system': '기기 설정',
  'settings.language.ko': '한국어',
  'settings.language.en': 'English',
  'settings.language.ja': '日本語',
  'settings.about': '정보',
  'settings.version': '버전',

  'diagnostics.title': '진단',
  'diagnostics.path': '경로 {path}',
  'diagnostics.found': '{count}개',
  'diagnostics.navFallback': ' · SPA실패',
  'diagnostics.loggedIn': '로그인',
  'diagnostics.authCaptured': '인증확보',
  'diagnostics.directCall': '직접호출',
  'diagnostics.browse': 'browse {count}건',
  'diagnostics.initialData': '초기데이터',
  'diagnostics.parsed': '파싱',
} as const;

export type MessageKey = keyof typeof ko;
export type Messages = Record<MessageKey, string>;
