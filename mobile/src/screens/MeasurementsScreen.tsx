import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getMeasurements, saveMeasurements, type MeasurementsPayload } from '@/api/client';
import { useTheme } from '@/hooks/useTheme';
import { useSettings } from '@/state/SettingsContext';
import {
  LengthUnit,
  cmToInches,
  inchesToCm,
  cmToFeetInches,
  feetInchesToCm,
  formatLength,
} from '../utils/units';

export default function MeasurementsScreen({ userId }: { userId: string }) {
  const { colors } = useTheme();
  const { city: globalCity, setCity: setGlobalCity } = useSettings();
  const [unit, setUnit] = useState<LengthUnit>('in');
  const [city, setCity] = useState(globalCity || 'Lahore');
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'loose'>('regular');

  // Internal values always kept in cm for accurate conversion & DB storage
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [chestCm, setChestCm] = useState<number | null>(null);
  const [shoulderCm, setShoulderCm] = useState<number | null>(null);
  const [waistCm, setWaistCm] = useState<number | null>(null);
  const [hipCm, setHipCm] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Feet + Inches input states for Height
  const [ftInput, setFtInput] = useState('');
  const [inInput, setInInput] = useState('');

  const applyData = (data: Partial<MeasurementsPayload>) => {
    if (data.preferred_unit) setUnit(data.preferred_unit);
    if (data.city) setCity(data.city);
    if (data.fit_preference) setFitPref(data.fit_preference);
    if (data.height_cm !== undefined) setHeightCm(data.height_cm ?? null);
    if (data.chest_cm !== undefined) setChestCm(data.chest_cm ?? null);
    if (data.shoulder_cm !== undefined) setShoulderCm(data.shoulder_cm ?? null);
    if (data.waist_cm !== undefined) setWaistCm(data.waist_cm ?? null);
    if (data.hip_cm !== undefined) setHipCm(data.hip_cm ?? null);
    if (data.height_cm) {
      const fi = cmToFeetInches(Number(data.height_cm));
      setFtInput(String(fi.feet));
      setInInput(String(fi.inches));
    }
  };

  useEffect(() => {
    const cacheKey = `measurements:${userId || 'local'}`;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(cacheKey);
        if (cached) applyData(JSON.parse(cached));
      } catch {
        // ignore local cache read issues
      }
      try {
        const remote = await getMeasurements();
        if (remote) applyData(remote);
      } catch {
        // offline or profiles table not created yet — local cache still works
      }
    })();
  }, [userId]);

  const toDisplay = (cm: number | null) => {
    if (cm == null) return '';
    if (unit === 'cm') return String(cm);
    if (unit === 'in') return String(cmToInches(cm));
    const { feet, inches } = cmToFeetInches(cm);
    return `${feet}' ${inches}"`;
  };

  const fromInputToCm = (raw: string): number | null => {
    const val = parseFloat(raw);
    if (Number.isNaN(val)) return null;
    if (unit === 'cm') return Number(val.toFixed(1));
    return inchesToCm(val);
  };

  const handleSave = async () => {
    setSaving(true);
    const finalHeight =
      unit === 'ft_in' && (ftInput || inInput)
        ? feetInchesToCm(parseFloat(ftInput) || 0, parseFloat(inInput) || 0)
        : heightCm;

    const cleanCity = city.trim() || 'Lahore';
    const payload: MeasurementsPayload = {
      preferred_unit: unit,
      city: cleanCity,
      fit_preference: fitPref,
      height_cm: finalHeight,
      chest_cm: chestCm,
      shoulder_cm: shoulderCm,
      waist_cm: waistCm,
      hip_cm: hipCm,
    };

    const cacheKey = `measurements:${userId || 'local'}`;
    await AsyncStorage.setItem(cacheKey, JSON.stringify(payload)).catch(() => {});
    setGlobalCity(cleanCity);
    setHeightCm(finalHeight);

    try {
      await saveMeasurements(payload);
      Alert.alert('Saved', 'Body measurements & default location saved.');
    } catch {
      Alert.alert(
        'Saved Locally',
        'Measurements & location saved on this device. (Create the profiles table in Supabase if you also want cloud sync.)',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={[styles.title, { color: colors.text }]}>Body Measurements & Location</Text>

      {/* 3-Way Unit Switcher: cm | in | ft + in */}
      <View style={styles.row}>
        {(['cm', 'in', 'ft_in'] as LengthUnit[]).map((u) => {
          const active = unit === u;
          return (
            <TouchableOpacity
              key={u}
              style={[
                styles.pill,
                { backgroundColor: active ? colors.accent : colors.surface, borderColor: active ? colors.accent : colors.border },
              ]}
              onPress={() => setUnit(u)}
            >
              <Text style={[styles.pillText, { color: active ? colors.onAccent : colors.text }]}>
                {u === 'ft_in' ? 'ft + in' : u.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Height Input (supports ft + in directly!) */}
      <Text style={[styles.label, { color: colors.textMuted }]}>
        Height ({formatLength(heightCm, 'cm')} / {formatLength(heightCm, 'ft_in')})
      </Text>
      {unit === 'ft_in' ? (
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1, color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            placeholder="Feet (e.g. 5)"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            value={ftInput}
            onChangeText={(t) => {
              setFtInput(t);
              setHeightCm(feetInchesToCm(parseFloat(t) || 0, parseFloat(inInput) || 0));
            }}
          />
          <TextInput
            style={[styles.input, { flex: 1, color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            placeholder="Inches (e.g. 9)"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            value={inInput}
            onChangeText={(t) => {
              setInInput(t);
              setHeightCm(feetInchesToCm(parseFloat(ftInput) || 0, parseFloat(t) || 0));
            }}
          />
        </View>
      ) : (
        <TextInput
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          placeholder={`Height in ${unit}`}
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          value={toDisplay(heightCm)}
          onChangeText={(t) => setHeightCm(fromInputToCm(t))}
        />
      )}

      {/* Chest, Shoulder, Waist, Hip */}
      {[
        { label: 'Chest', val: chestCm, set: setChestCm },
        { label: 'Shoulder', val: shoulderCm, set: setShoulderCm },
        { label: 'Waist', val: waistCm, set: setWaistCm },
        { label: 'Hip', val: hipCm, set: setHipCm },
      ].map((f) => (
        <View key={f.label}>
          <Text style={[styles.label, { color: colors.textMuted }]}>
            {f.label} ({formatLength(f.val, 'cm')} | {formatLength(f.val, 'in')})
          </Text>
          <TextInput
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            placeholder={`${f.label} (${unit === 'ft_in' ? 'in' : unit})`}
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            value={unit === 'ft_in' ? (f.val != null ? String(cmToInches(f.val)) : '') : toDisplay(f.val)}
            onChangeText={(t) => f.set(fromInputToCm(t))}
          />
        </View>
      ))}

      {/* Default City / Google Maps link / lat,lon */}
      <Text style={[styles.label, { color: colors.textMuted }]}>Default City, lat,lon, or Google Maps Link</Text>
      <TextInput
        style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
        placeholder="e.g. Lahore, 31.5204,74.3587, or Google Maps URL"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        value={city}
        onChangeText={setCity}
      />

      {/* Fit Preference */}
      <Text style={[styles.label, { color: colors.textMuted }]}>Preferred Fit</Text>
      <View style={styles.row}>
        {(['slim', 'regular', 'loose'] as const).map((pref) => {
          const active = fitPref === pref;
          return (
            <TouchableOpacity
              key={pref}
              style={[
                styles.pill,
                { backgroundColor: active ? colors.accent : colors.surface, borderColor: active ? colors.accent : colors.border },
              ]}
              onPress={() => setFitPref(pref)}
            >
              <Text style={[styles.pillText, { color: active ? colors.onAccent : colors.text }]}>
                {pref.toUpperCase()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.accent }]} onPress={handleSave} disabled={saving}>
        <Text style={[styles.saveText, { color: colors.onAccent }]}>{saving ? 'Saving...' : 'Save Measurements'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  pillText: { fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  saveBtn: {
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  saveText: { fontWeight: '700' },
});
