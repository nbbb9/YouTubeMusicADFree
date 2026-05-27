import './global.css';
import React from 'react';
import {StatusBar, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {HomeScreen} from './src/screens/HomeScreen';

const Tab = createBottomTabNavigator();
const BlankScreen = () => <View className="flex-1 bg-zinc-950" />;

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#09090b" />
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={{
            headerShown: false,
            tabBarStyle: {
              backgroundColor: '#09090b',
              borderTopWidth: 0,
              elevation: 0,
              height: 85,
              paddingBottom: 25,
              position: 'absolute',
            },
            tabBarActiveTintColor: '#ffffff',
            tabBarInactiveTintColor: '#52525b',
          }}>
          <Tab.Screen name="Home" component={HomeScreen} options={{tabBarLabel: '플레이어'}} />
          <Tab.Screen name="Library" component={BlankScreen} options={{tabBarLabel: '보관함'}} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

export default App;
