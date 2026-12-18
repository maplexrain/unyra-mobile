import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>React Native · Expo</Text>
      </View>
      <Text style={styles.title}>Hello World</Text>
      <Text style={styles.subtitle}>Unyra 移动端已启动</Text>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F6F2',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  badge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D8D5CC',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 20,
  },
  badgeText: {
    fontSize: 12,
    letterSpacing: 0.6,
    color: '#6B665C',
  },
  title: {
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#1F1B17',
  },
  subtitle: {
    marginTop: 10,
    fontSize: 16,
    color: '#6B665C',
  },
});