import React from 'react';
import { useRouter } from 'expo-router';
import { SignInScreen } from '../screens/SignInScreen';

export default function SignInRoute() {
  const router = useRouter();
  return (
    <SignInScreen
      onComplete={() => {
        router.replace('/(tabs)/home');
      }}
    />
  );
}
