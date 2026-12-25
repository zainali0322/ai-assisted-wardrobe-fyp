import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  estimateMeasurements,
  getMeasurements,
  saveMeasurements,
  type MeasurementsPayload,
  type PantType,
} from '@/api/client';
import { CameraMeasureAnimation } from '@/components/Animations';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { useSettings, type GenderPref } from '@/state/SettingsContext';
import { Radius } from '@/theme/radius';
import { Spacing } from '@/theme/spacing';
import { Typography } from '@/theme/typography';

import {
  LengthUnit,
  cmToFeetInches,
  cmToInches,
  feetInchesToCm,
  formatLength,
  inchesToCm,
} from '../utils/units';

const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const COLLAR_SIZES = ['14', '14.5', '15', '15.5', '16', '16.5', '17'];
const PANT_TYPES: { value: PantType; label: string }[] = [
  { value: 'slim', label: 'Slim' },
  { value: 'regular', label: 'Regular' },
  { value: 'straight', label: 'Straight' },
  { value: 'loose', label: 'Loose' },
  { value: 'cargo', label: 'Cargo' },
];

function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (val: T) => void;
  options: { value: T; label: string }[];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 6,
        backgroundColor: colors.background,
        padding: 4,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: colors.border,
      }}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={{
              flex: 1,
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: Radius.pill,
              alignItems: 'center',
              backgroundColor: active ? colors.accent : 'transparent',
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: active ? colors.onAccent : colors.textMuted,
              }}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function MeasurementsScreen({ userId }: { userId: string }) {
  const { colors } = useTheme();
  const { city: globalCity, setCity: setGlobalCity, gender, setGender } = useSettings();
  const [unit, setUnit] = useState<LengthUnit>('in');
  const [city, setCity] = useState(globalCity || 'Lahore');
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'loose'>('regular');
  const [detecting, setDetecting] = useState(false);

  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [chestCm, setChestCm] = useState<number | null>(null);
  const [shoulderCm, setShoulderCm] = useState<number | null>(null);
  const [waistCm, setWaistCm] = useState<number | null>(null);
  const [hipCm, setHipCm] = useState<number | null>(null);

  const [shirtSize, setShirtSize] = useState<string>('');
  const [collarSize, setCollarSize] = useState<string>('');
  const [pantWaist, setPantWaist] = useState<string>('');
  const [pantType, setPantType] = useState<PantType>('regular');
  const [saving, setSaving] = useState(false);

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
    if (data.shirt_size !== undefined) setShirtSize(data.shirt_size || '');
    if (data.collar_size !== undefined) setCollarSize(data.collar_size || '');
    if (data.pant_waist !== undefined) setPantWaist(data.pant_waist || '');
    if (data.pant_type) setPantType(data.pant_type);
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
        // offline or profiles table not updated yet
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

  const handleCameraDetect = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Camera permission is needed to detect your measurements.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.85, base64: true });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset?.base64) return;
    setDetecting(true);
    try {
      const defaultPhotoPath = `${(FileSystem as any).documentDirectory || ''}vton_default_${userId || 'local'}.jpg`;
      if (defaultPhotoPath) {
        FileSystem.writeAsStringAsync(defaultPhotoPath, asset.base64, {
          encoding: (FileSystem as any).EncodingType?.Base64 ?? 'base64',
        }).catch(() => {});
      }
      const est = await estimateMeasurements(asset.base64);
      if (est.height_cm != null) setHeightCm(est.height_cm);
      if (est.shoulder_cm != null) setShoulderCm(est.shoulder_cm);
      if (est.chest_cm != null) setChestCm(est.chest_cm);
      if (est.waist_cm != null) setWaistCm(est.waist_cm);
      if (est.hip_cm != null) setHipCm(est.hip_cm);
      if (est.shirt_size) setShirtSize(est.shirt_size);
      Alert.alert('Measurements Detected', est.note || 'Review and edit any measurement below, then tap Save.');
    } catch (e) {
      Alert.alert('Detection Failed', e instanceof Error ? e.message : 'Could not estimate measurements.');
    } finally {
      setDetecting(false);
    }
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
      shirt_size: shirtSize.trim() || null,
      collar_size: collarSize.trim() || null,
      pant_waist: pantWaist.trim() || null,
      pant_type: pantType,
    };

    const cacheKey = `measurements:${userId || 'local'}`;
    await AsyncStorage.setItem(cacheKey, JSON.stringify(payload)).catch(() => {});
    setGlobalCity(cleanCity);
    setHeightCm(finalHeight);

    try {
      await saveMeasurements(payload);
      Alert.alert('Saved', 'One-time measurements, sizes & location saved.');
    } catch {
      Alert.alert('Saved Locally', 'Measurements & sizes saved on this device.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}>
      <View style={[styles.headerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>ONE-TIME FIT PROFILE</Text>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Body & Fit Settings</Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          Save once — used automatically for shirt/pant sizing and virtual try-on previews.
        </Text>
        <Button
          title={detecting ? 'Detecting from camera…' : 'Auto-Detect from Camera Photo'}
          icon="camera-outline"
          variant="secondary"
          compact
          loading={detecting}
          onPress={handleCameraDetect}
        />
        {detecting ? <CameraMeasureAnimation /> : null}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>STYLE & GENDER PREFERENCE</Text>
        <SegmentedControl<GenderPref>
          value={gender}
          onChange={setGender}
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
            { value: 'modest', label: 'Modest' },
            { value: 'all', label: 'All' },
          ]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>UNITS</Text>
        <SegmentedControl
          value={unit}
          onChange={setUnit}
          options={[
            { value: 'cm', label: 'CM' },
            { value: 'in', label: 'Inches' },
            { value: 'ft_in', label: 'ft + in' },
          ]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>SHIRT & COLLAR SIZE</Text>
        <Text style={[Typography.caption, { color: colors.textMuted }]}>
          Select standard shirt size (S–XXL) or dress-shirt collar size (inches)
        </Text>

        <View style={styles.chipWrap}>
          {SHIRT_SIZES.map((sz) => {
            const active = shirtSize === sz;
            return (
              <Pressable
                key={sz}
                onPress={() => setShirtSize(active ? '' : sz)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.background,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? colors.onAccent : colors.text,
                  }}>
                  {sz}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[Typography.label, { color: colors.text, marginTop: 4 }]}>Collar Size (in)</Text>
        <View style={styles.chipWrap}>
          {COLLAR_SIZES.map((cz) => {
            const active = collarSize === cz;
            return (
              <Pressable
                key={cz}
                onPress={() => setCollarSize(active ? '' : cz)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.background,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? colors.onAccent : colors.text,
                  }}>
                  {cz}&quot;
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>PANT WAIST & FIT TYPE</Text>
        <TextInput
          style={[
            styles.input,
            Typography.body,
            { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
          ]}
          placeholder="Pant waist size (e.g. 30, 32, 34)"
          placeholderTextColor={colors.textMuted}
          keyboardType="numeric"
          value={pantWaist}
          onChangeText={setPantWaist}
        />

        <Text style={[Typography.label, { color: colors.text, marginTop: 4 }]}>Pant Cut / Type</Text>
        <View style={styles.chipWrap}>
          {PANT_TYPES.map((pt) => {
            const active = pantType === pt.value;
            return (
              <Pressable
                key={pt.value}
                onPress={() => setPantType(pt.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.background,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? colors.onAccent : colors.text,
                  }}>
                  {pt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[Typography.caption, { color: colors.textMuted }]}>
          Note: Shalwar Kameez uses relaxed natural drape automatically since tailoring/alteration is common.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>BODY PROPORTIONS</Text>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Text style={[Typography.label, { color: colors.text }]}>Height</Text>
            <Text style={[Typography.caption, { color: colors.textMuted }]}>
              {formatLength(heightCm, 'cm')} · {formatLength(heightCm, 'ft_in')}
            </Text>
          </View>
          {unit === 'ft_in' ? (
            <View style={styles.row}>
              <TextInput
                style={[
                  styles.input,
                  Typography.body,
                  { flex: 1, color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
                ]}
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
                style={[
                  styles.input,
                  Typography.body,
                  { flex: 1, color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
                ]}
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
              style={[
                styles.input,
                Typography.body,
                { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
              ]}
              placeholder={`Height in ${unit}`}
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={toDisplay(heightCm)}
              onChangeText={(t) => setHeightCm(fromInputToCm(t))}
            />
          )}
        </View>

        {[
          { label: 'Chest', val: chestCm, set: setChestCm },
          { label: 'Shoulder', val: shoulderCm, set: setShoulderCm },
          { label: 'Waist', val: waistCm, set: setWaistCm },
          { label: 'Hip', val: hipCm, set: setHipCm },
        ].map((f) => (
          <View key={f.label} style={styles.field}>
            <View style={styles.labelRow}>
              <Text style={[Typography.label, { color: colors.text }]}>{f.label}</Text>
              <Text style={[Typography.caption, { color: colors.textMuted }]}>
                {formatLength(f.val, 'cm')} · {formatLength(f.val, 'in')}
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                Typography.body,
                { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
              ]}
              placeholder={`${f.label} (${unit === 'ft_in' ? 'in' : unit})`}
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={unit === 'ft_in' ? (f.val != null ? String(cmToInches(f.val)) : '') : toDisplay(f.val)}
              onChangeText={(t) => f.set(fromInputToCm(t))}
            />
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>OVERALL FIT PREFERENCE</Text>
        <SegmentedControl
          value={fitPref}
          onChange={setFitPref}
          options={[
            { value: 'slim', label: 'Slim' },
            { value: 'regular', label: 'Regular' },
            { value: 'loose', label: 'Loose' },
          ]}
        />

        <Text style={[styles.kicker, { color: colors.textMuted, marginTop: Spacing.xs }]}>DEFAULT LOCATION</Text>
        <TextInput
          style={[
            styles.input,
            Typography.body,
            { color: colors.text, backgroundColor: colors.background, borderColor: colors.border },
          ]}
          placeholder="City, lat,lon, or Google Maps URL"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          value={city}
          onChangeText={setCity}
        />
      </View>

      <Button title={saving ? 'Saving...' : 'Save Measurements'} icon="checkmark" onPress={handleSave} loading={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: Spacing.md + 2, gap: Spacing.md, paddingBottom: Spacing.xxl },
  headerCard: {
    borderRadius: Radius.xl + 4,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: 6,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  headerTitle: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSub: {
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.md + 2,
    gap: Spacing.sm + 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  field: { gap: 5 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  row: { flexDirection: 'row', gap: Spacing.sm },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 46,
  },
});