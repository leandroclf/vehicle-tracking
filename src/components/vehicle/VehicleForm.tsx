import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/Button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { FormFieldWithValidation } from '@/components/ui/form-field-with-validation';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { LoadingOverlay } from '@/components/ui/loading-overlay';
import { cn } from '@/lib/utils';
import { VEHICLE_TYPE_LABELS, VEHICLE_TYPES, vehicleFormSchema, type VehicleFormData } from '@/lib/vehicles/vehicle-schema';

interface VehicleFormProps {
  isEdit?: boolean;
  initialData?: {
    id?: string;
    name?: string;
    plate?: string;
    model?: string;
    year?: string;
    color?: string;
    type?: string;
    deviceId?: string;
    status?: string;
  };
  onSubmit: (data: VehicleFormData & { id?: string }) => void;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
  "data-testid"?: string;
}

const VehicleForm: React.FC<VehicleFormProps> = ({
  isEdit = false,
  initialData = {},
  onSubmit,
  onCancel,
  isLoading = false,
  className,
  "data-testid": testId
}) => {
  const form = useForm<VehicleFormData>({
    resolver: zodResolver(vehicleFormSchema),
    defaultValues: {
      name: initialData.name || '',
      plate: initialData.plate || '',
      model: initialData.model || '',
      year: initialData.year || '',
      color: initialData.color || '',
      type: VEHICLE_TYPES.find((type) => type === initialData.type) ?? (isEdit ? 'other' : 'car'),
      deviceId: initialData.deviceId || '',
      status: (initialData.status as 'active' | 'inactive' | 'maintenance') || 'active'
    }
  });

  const statusOptions = [
    { value: 'active', label: 'Ativo' },
    { value: 'inactive', label: 'Inativo' },
    { value: 'maintenance', label: 'Em Manutenção' }
  ] as const;

  const handleFormSubmit = (data: VehicleFormData) => {
    onSubmit({
      ...data,
      ...(isEdit && initialData.id ? { id: initialData.id } : {})
    });
  };

  return (
    <Card className={cn("relative", className)} data-testid={testId}>
      {isLoading && <LoadingOverlay isLoading overlay />}
      
      <CardHeader>
        <CardTitle>
          {isEdit ? 'Editar Veículo' : 'Novo Veículo'}
        </CardTitle>
      </CardHeader>
      
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormFieldWithValidation
                control={form.control}
                name="name"
                label="Nome"
                placeholder="Ex: Carro da frota 01"
                required
                data-testid="vehicle-form-name"
              />

              <FormFieldWithValidation
                control={form.control}
                name="plate"
                label="Placa"
                placeholder="ABC-1234 ou ABC1A23"
                required
                inputClassName="uppercase"
                data-testid="vehicle-form-plate"
              />

              <FormFieldWithValidation
                control={form.control}
                name="model"
                label="Modelo"
                placeholder="Ex: Honda Civic"
                required
                data-testid="vehicle-form-model"
              />

              <FormFieldWithValidation
                control={form.control}
                name="year"
                label="Ano"
                type="number"
                placeholder="2023"
                data-testid="vehicle-form-year"
              />

              <FormFieldWithValidation
                control={form.control}
                name="color"
                label="Cor"
                placeholder="Ex: Branco"
                data-testid="vehicle-form-color"
              />

              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel className="after:content-['*'] after:ml-0.5 after:text-red-500">Tipo</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="vehicle-form-type">
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {VEHICLE_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>{VEHICLE_TYPE_LABELS[type]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormFieldWithValidation
                control={form.control}
                name="deviceId"
                label="IMEI do rastreador"
                placeholder="15 dígitos"
                description="Deixe em branco se o veículo não tiver rastreador."
                className="md:col-span-2"
                data-testid="vehicle-form-imei"
              />

              <div className="md:col-span-2">
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel className="after:content-['*'] after:ml-0.5 after:text-red-500">
                        Status
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="vehicle-form-status">
                            <SelectValue placeholder="Selecione o status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {statusOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={isLoading}
                data-testid="vehicle-form-cancel"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isLoading || !form.formState.isValid}
                data-testid="vehicle-form-submit"
              >
                {isLoading ? 'Salvando...' : (isEdit ? 'Atualizar' : 'Criar')}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};

export default VehicleForm;