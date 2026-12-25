import { z } from 'zod';

export const VEHICLE_TYPE_LABELS = {
  car: 'Carro ou utilitário',
  motorcycle: 'Motocicleta',
  truck: 'Caminhão',
  van: 'Van',
  bus: 'Ônibus ou micro-ônibus',
  tractor: 'Trator',
  boat: 'Barco',
  jetski: 'Jet ski',
  other: 'Outro',
} as const;

export type VehicleType = keyof typeof VEHICLE_TYPE_LABELS;

export const VEHICLE_TYPES = Object.keys(VEHICLE_TYPE_LABELS) as [VehicleType, ...VehicleType[]];

export function vehicleTypeLabel(type?: string | null): string {
  return VEHICLE_TYPE_LABELS[type as VehicleType] ?? 'Não informado';
}

/** IMEI do rastreador; vazio quando o veículo não tem rastreador. */
export const imeiField = z.string().trim().regex(/^(\d{15})?$/, 'IMEI deve ter 15 dígitos');

/** Corpo de POST /api/vehicles. O PUT aceita qualquer subconjunto. */
export const vehicleSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  licensePlate: z.string().min(3, 'Placa deve ter pelo menos 3 caracteres'),
  type: z.enum(VEHICLE_TYPES).default('car'),
  model: z.string().optional(),
  year: z.number().int().positive().optional(),
  // null desvincula; vazio não pode ir ao banco porque a coluna é única
  deviceId: imeiField.transform((imei) => imei || null).optional(),
  status: z.enum(['active', 'inactive', 'maintenance']).default('active'),
  color: z.string().optional(),
  vin: z.string().optional(),
});

/** Formulário de cadastro e edição. */
export const vehicleFormSchema = z.object({
  name: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  plate: z.string()
    .trim()
    .toUpperCase()
    .min(1, 'Placa é obrigatória')
    .regex(/^[A-Z]{3}-?[0-9]{4}$|^[A-Z]{3}[0-9][A-Z][0-9]{2}$/, 'Formato de placa inválido (AAA-0000 ou AAA0A00)'),
  type: z.enum(VEHICLE_TYPES, { required_error: 'Tipo é obrigatório' }),
  model: z.string()
    .min(1, 'Modelo é obrigatório')
    .min(2, 'Modelo deve ter pelo menos 2 caracteres'),
  year: z.string()
    .optional()
    .refine((value) => {
      if (!value) return true;
      const year = parseInt(value, 10);
      return year >= 1900 && year <= new Date().getFullYear() + 1;
    }, 'Ano deve estar entre 1900 e o próximo ano'),
  color: z.string().optional(),
  deviceId: imeiField,
  status: z.enum(['active', 'inactive', 'maintenance'], { required_error: 'Status é obrigatório' }),
});

export type VehicleFormData = z.infer<typeof vehicleFormSchema>;

/** Converte o formulário no corpo aceito por /api/vehicles. */
export function toVehiclePayload({ plate, year, ...data }: VehicleFormData) {
  return { ...data, licensePlate: plate, year: year ? parseInt(year, 10) || undefined : undefined };
}
