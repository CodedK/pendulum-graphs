import type { DepOptimizationOptions } from 'vite'
export function windowsPackageFiles(): NonNullable<
  NonNullable<DepOptimizationOptions['esbuildOptions']>['plugins']
>
