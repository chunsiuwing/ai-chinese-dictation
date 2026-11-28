import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path, Rect, Line } from 'react-native-svg';

export type NavRoute = 'home' | 'setup' | 'dictation' | 'stroke' | 'notes';

interface AppNavBarProps {
  currentRoute: NavRoute;
}

export const AppNavBar: React.FC<AppNavBarProps> = ({ currentRoute }) => {
  return (
    <View style={styles.navBar}>
      {/* 1. 品牌首頁 */}
      <TouchableOpacity
        style={[styles.navItem, currentRoute === 'home' && styles.navItemActive]}
        onPress={() => router.push('/' as any)}
        activeOpacity={0.7}
      >
        <View style={styles.iconContainer}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill={currentRoute === 'home' ? '#111111' : 'none'} stroke={currentRoute === 'home' ? '#111111' : '#6B7280'} strokeWidth={2}>
            <Path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <Polyline points="9 22 9 12 15 12 15 22" fill="#FFFFFF" />
          </Svg>
        </View>
        <Text style={[styles.navText, currentRoute === 'home' && styles.navTextActive]}>
          品牌首頁
        </Text>
      </TouchableOpacity>

      {/* 2. 影低課本(設定) */}
      <TouchableOpacity
        style={[styles.navItem, currentRoute === 'setup' && styles.navItemActive]}
        onPress={() => router.push('/dictation-setup' as any)}
        activeOpacity={0.7}
      >
        <View style={styles.iconContainer}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={currentRoute === 'setup' ? '#111111' : '#6B7280'} strokeWidth={2}>
            <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <Line x1="16" y1="13" x2="8" y2="13" />
            <Line x1="16" y1="17" x2="8" y2="17" />
            <Line x1="10" y1="9" x2="8" y2="9" />
          </Svg>
        </View>
        <Text style={[styles.navText, currentRoute === 'setup' && styles.navTextActive]}>
          影低課本
        </Text>
      </TouchableOpacity>

      {/* 3. AI中文老師讀(默書) */}
      <TouchableOpacity
        style={[styles.navItem, currentRoute === 'dictation' && styles.navItemActive]}
        onPress={() => router.push('/dictation' as any)}
        activeOpacity={0.7}
      >
        <View style={styles.iconContainer}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill={currentRoute === 'dictation' ? '#111111' : 'none'} stroke={currentRoute === 'dictation' ? '#111111' : '#6B7280'} strokeWidth={2}>
            <Path d="M11 5L6 9H2V15H6L11 19V5Z" />
            <Path d="M15.54 8.46C16.48 9.4 17 10.66 17 12C17 13.34 16.48 14.6 15.54 15.54" strokeLinecap="round" />
            <Path d="M19.07 4.93C20.94 6.8 22 9.34 22 12C22 14.66 20.94 17.2 19.07 19.07" strokeLinecap="round" />
          </Svg>
        </View>
        <Text style={[styles.navText, currentRoute === 'dictation' && styles.navTextActive]}>
          AI讀默書
        </Text>
      </TouchableOpacity>

      {/* 4. 米字格筆順(學字) */}
      <TouchableOpacity
        style={[styles.navItem, currentRoute === 'stroke' && styles.navItemActive]}
        onPress={() => router.push('/stroke-order' as any)}
        activeOpacity={0.7}
      >
        <View style={styles.iconContainer}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={currentRoute === 'stroke' ? '#111111' : '#6B7280'} strokeWidth={2}>
            <Rect x="3" y="3" width="18" height="18" rx="3" stroke={currentRoute === 'stroke' ? '#B8332E' : '#6B7280'} />
            <Line x1="3" y1="12" x2="21" y2="12" strokeDasharray="3 3" />
            <Line x1="12" y1="3" x2="12" y2="21" strokeDasharray="3 3" />
            <Line x1="3" y1="3" x2="21" y2="21" strokeDasharray="3 3" />
            <Line x1="21" y1="3" x2="3" y2="21" strokeDasharray="3 3" />
          </Svg>
        </View>
        <Text style={[styles.navText, currentRoute === 'stroke' && styles.navTextActive]}>
          米字格筆順
        </Text>
      </TouchableOpacity>
    </View>
  );
};

// Polyline component helper for SVG
const Polyline = ({ points, fill }: { points: string; fill?: string }) => {
  return <Path d={`M${points.split(' ').join('L')}`} fill={fill || 'none'} />;
};

const styles = StyleSheet.create({
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
    paddingVertical: 8,
    paddingHorizontal: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: -3 },
    shadowRadius: 8,
    elevation: 8,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 12,
  },
  navItemActive: {
    backgroundColor: '#F9FAFB',
  },
  iconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  navText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  navTextActive: {
    color: '#111111',
    fontWeight: '900',
  },
});
