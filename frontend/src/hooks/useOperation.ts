import { useMutation, useQueryClient } from '@tanstack/react-query'

export function useOperation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: () => client.invalidateQueries(),
  })
}
