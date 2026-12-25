import { toVehiclePayload, vehicleFormSchema, vehicleSchema, vehicleTypeLabel } from '../vehicle-schema';

const form = { name: 'Frota 01', plate: 'abc1d23', type: 'truck', model: 'Volvo', year: '2024', color: '', deviceId: '', status: 'active' };

describe('cadastro de veículo', () => {
  it('aceita placa em minúsculas e gera um corpo válido para a API', () => {
    const payload = toVehiclePayload(vehicleFormSchema.parse(form));
    expect(payload).toMatchObject({ licensePlate: 'ABC1D23', year: 2024, type: 'truck' });
    expect(vehicleSchema.parse(payload).deviceId).toBeNull();
  });

  it('envia o ano vazio como null, para apagar o valor gravado', () => {
    expect(toVehiclePayload(vehicleFormSchema.parse({ ...form, year: '' })).year).toBeNull();
  });

  it.each(['123', '35000000000000a', '1234567890123456'])('recusa o IMEI %s', (deviceId) => {
    expect(vehicleFormSchema.safeParse({ ...form, deviceId }).success).toBe(false);
  });

  it('não inventa campos ausentes na atualização parcial', () => {
    expect(vehicleSchema.partial().parse({ name: 'Novo' })).toEqual({ name: 'Novo' });
  });

  it('nomeia tipo desconhecido sem supor carro', () => {
    expect(vehicleTypeLabel('truck')).toBe('Caminhão');
    expect(vehicleTypeLabel('nave')).toBe('Não informado');
  });
});
