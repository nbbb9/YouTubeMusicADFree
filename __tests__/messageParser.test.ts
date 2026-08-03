import {parseWebMessage} from '@/core/youtube/messageParser';

const encode = (value: unknown) => JSON.stringify(value);

describe('parseWebMessage', () => {
  it('망가진 입력은 조용히 null', () => {
    expect(parseWebMessage('not json')).toBeNull();
    expect(parseWebMessage('null')).toBeNull();
    expect(parseWebMessage('[1,2]')).toBeNull();
    expect(parseWebMessage(encode({payload: {}}))).toBeNull();
    expect(parseWebMessage(encode({type: 'UNKNOWN'}))).toBeNull();
  });

  it('TRACK 의 각 필드를 타입별로 방어한다', () => {
    const message = parseWebMessage(
      encode({
        type: 'TRACK',
        payload: {
          videoId: 'abc',
          title: 'T',
          artist: 42, // 숫자로 와도 빈 문자열로 떨어져야 한다
          isPlaying: 'true', // 문자열 'true' 에 속으면 안 된다
          position: 'x',
          duration: 100,
          isLoading: 1, // 숫자 1 도 true 로 새면 안 된다
        },
      }),
    );

    expect(message).toEqual({
      type: 'TRACK',
      payload: {
        videoId: 'abc',
        title: 'T',
        artist: '',
        coverUrl: '',
        isPlaying: false,
        position: 0,
        duration: 100,
        isLoading: false,
      },
    });
  });

  it('LIBRARY 는 id/title 이 온전한 항목만 남긴다', () => {
    const message = parseWebMessage(
      encode({
        type: 'LIBRARY',
        payload: [
          {id: 'LM', title: '좋아요', subtitle: '자동', thumbnailUrl: 'u'},
          {id: '', title: '제목만'},
          {id: '아이디만', title: ''},
          'not an object',
        ],
      }),
    );

    expect(message).toEqual({
      type: 'LIBRARY',
      payload: [{id: 'LM', title: '좋아요', subtitle: '자동', thumbnailUrl: 'u'}],
    });
  });

  it('DIAG 의 불리언은 정확히 true 일 때만 true', () => {
    const message = parseWebMessage(
      encode({type: 'DIAG', payload: {path: 'a/b', loggedIn: 1, browseSeen: 2}}),
    );

    expect(message).toEqual({
      type: 'DIAG',
      payload: {
        path: 'a/b',
        loggedIn: false,
        browseSeen: 2,
        initialDataSeen: false,
        lastFound: 0,
        navFallback: false,
        authCaptured: false,
        directStatus: '',
        premiumEscapes: 0,
      },
    });
  });

  it('READY 와 LOG', () => {
    expect(parseWebMessage(encode({type: 'READY'}))).toEqual({type: 'READY'});
    expect(parseWebMessage(encode({type: 'LOG', payload: 'hi'}))).toEqual({
      type: 'LOG',
      payload: 'hi',
    });
  });
});
