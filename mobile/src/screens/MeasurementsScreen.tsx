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
import { supabase } from '../lib/supabase'; // apne supabase client ka path lagayein
import {
  LengthUnit,
  cmToInches,
  inchesToCm,
  cmToFeetInches,
  feetInchesToCm,
  formatLength,
} from '../utils/units';

export default function MeasurementsScreen({ userId }: { userId: string }) {
  const [unit, setUnit] = useState<LengthUnit>('in');
  const [city, setCity] = useState('Lahore');
  const [fitPref, setFitPref] = useState<'slim' | 'regular' | 'loose'>('regular');

  // Internal values always kept in cm for accurate conversion & DB storage
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [chestCm, setChestCm] = useState<number | null>(null);
  const [shoulderCm, setShoulderCm] = useState<number | null>(null);
  const [waistCm, setWaistCm] = useState<number | null>(null);
  const [hipCm, setHipCm] = useState<number | null>(null);

  // Feet + Inches input states for Height
  const [ftInput, setFtInput] = useState('');
  const [inInput, setInInput] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      if (data) {
        if (data.preferred_unit) setUnit(data.preferred_unit);
        if (data.city) setCity(data.city);
        if (data.fit_preference) setFitPref(data.fit_preference);
        setHeightCm(data.height_cm);
        setChestCm(data.chest_cm);
        setShoulderCm(data.shoulder_cm);
        setWaistCm(data.waist_cm);
        setHipCm(data.hip_cm);
        if (data.height_cm) {
          const fi = cmToFeetInches(Number(data.height_cm));
          setFtInput(String(fi.feet));
          setInInput(String(fi.inches));
        }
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
    if (unit === 'in') return inchesToCm(val);
    return inchesToCm(val);
  };

  const handleSave = async () => {
    const finalHeight =
      unit === 'ft_in'
        ? feetInchesToCm(parseFloat(ftInput) || 0, parseFloat(inInput) || 0)
        : heightCm;

    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      preferred_unit: unit,
      city: city.trim() || 'Lahore',
      fit_preference: fitPref,
      height_cm: finalHeight,
      chest_cm: chestCm,
      shoulder_cm: shoulderCm,
      waist_cm: waistCm,
      hip_cm: hipCm,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      Alert.alert('Save Error', error.message);
    } else {
      setHeightCm(finalHeight);
      Alert.alert('Saved', 'Body measurements & default city updated.');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.title}>Body Measurements & Location</Text>

      {/* 3-Way Unit Switcher: cm | in | ft + in */}
      <View style={styles.row}>
        {(['cm', 'in', 'ft_in'] as LengthUnit[]).map((u) => (
          <TouchableOpacity
            key={u}
            style={[styles.pill, unit === u && styles.pillActive]}
            onPress={() => setUnit(u)}
          >
            <Text style={[styles.pillText, unit === u && styles.pillTextActive]}>
              {u === 'ft_in' ? 'ft + in' : u.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Height Input (supports ft + in directly!) */}
      <Text style={styles.label}>
        Height ({formatLength(heightCm, 'cm')} / {formatLength(heightCm, 'ft_in')})
      </Text>
      {unit === 'ft_in' ? (
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Feet (e.g. 5)"
            keyboardType="numeric"
            value={ftInput}
            onChangeText={(t) => {
              setFtInput(t);
              setHeightCm(feetInchesToCm(parseFloat(t) || 0, parseFloat(inInput) || 0));
            }}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Inches (e.g. 9)"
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
          style={styles.input}
          placeholder={`Height in ${unit}`}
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
          <Text style={styles.label}>
            {f.label} ({formatLength(f.val, 'cm')} | {formatLength(f.val, 'in')})
          </Text>
          <TextInput
            style={styles.input}
            placeholder={`${f.label} (${unit === 'ft_in' ? 'in' : unit})`}
            keyboardType="numeric"
            value={unit === 'ft_in' ? (f.val != null ? String(cmToInches(f.val)) : '') : toDisplay(f.val)}
            onChangeText={(t) => f.set(fromInputToCm(t))}
          />
        </View>
      ))}

      {/* Default City */}
      <Text style={styles.label}>Default City (Weather)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Lahore, Islamabad, Karachi"
        value={city}
        onChangeText={setCity}
      />

      {/* Fit Preference */}
      <Text style={styles.label}>Preferred Fit</Text>
      <View style={styles.row}>
        {(['slim', 'regular', 'loose'] as const).map((pref) => (
          <TouchableOpacity
            key={pref}
            style={[styles.pill, fitPref === pref && styles.pillActive]}
            onPress={() => setFitPref(pref)}
          >
            <Text style={[styles.pillText, fitPref === pref && styles.pillTextActive]}>
              {pref.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
        <Text style={styles.saveText}>Save Measurements</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  pillActive: { backgroundColor: '#111827', borderColor: '#111827' },
  pillText: { fontWeight: '600', color: '#374151' },
  pillTextActive: { color: '#fff' },
  label: { fontSize: 13, fontWeight: '600', color: '#4b5563', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  saveBtn: {
    backgroundColor: '#111827',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  saveText: { color: '#fff', fontWeight: '700' },
});