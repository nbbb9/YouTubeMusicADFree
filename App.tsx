import React from 'react';
import {StatusBar, useColorScheme, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {YoutubeWebPlayer} from './src/components/YoutubeWebPlayer';

const Tab = createBottomTabNavigator();

// 추후 확장할 빈 스크린 컴포넌트
const BlankScreen = () => <View className="flex-1 bg-zinc-950" />;

function App() {
  // 기기의 다크모드 설정 상태를 감지하여 상단 상태바 글자색(흰/검)을 결정합니다.
  const isDarkMode = useColorScheme() === 'dark';

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor="#09090b" // 상태바 배경색도 모던한 톤으로 맞춤
      />
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            headerShown: false,
            tabBarStyle: {
              backgroundColor: '#09090b', // Zinc-950 다크모드
              borderTopWidth: 0,
              elevation: 0,
              height: 85,
              paddingBottom: 25,
              position: 'absolute',
            },
            tabBarActiveTintColor: '#ffffff',
            tabBarInactiveTintColor: '#52525b', // Zinc-500
          }}>
          <Tab.Screen name="Home" component={YoutubeWebPlayer} options={{tabBarLabel: '홈'}} />
          <Tab.Screen name="Explore" component={BlankScreen} options={{tabBarLabel: '둘러보기'}} />
          <Tab.Screen name="Library" component={BlankScreen} options={{tabBarLabel: '보관함'}} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

export default App;
