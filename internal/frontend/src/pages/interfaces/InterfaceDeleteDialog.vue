<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'confirmDeleteInterface',
]);
const interfaceDelete = defineModel('interfaceDelete');
</script>

<template>
<div class="interface-delete-modal fixed inset-0 overflow-y-auto">
  <div class="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
    <div class="fixed inset-0 transition-opacity" aria-hidden="true">
      <div class="absolute inset-0 bg-gray-500 dark:bg-black opacity-75 dark:opacity-50"></div>
    </div>
    <span class="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
    <div class="inline-block align-bottom bg-white dark:bg-neutral-700 rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg w-full"
      role="dialog" aria-modal="true">
      <div class="bg-white dark:bg-neutral-700 px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
        <div class="sm:flex sm:items-start">
          <div class="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-red-100 sm:mx-0 sm:h-10 sm:w-10">
            <svg class="h-6 w-6 text-red-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div class="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
            <h3 class="text-lg leading-6 font-medium text-gray-900 dark:text-neutral-200">Delete Interface</h3>
            <div class="mt-2">
              <p class="text-sm text-gray-500 dark:text-neutral-300">
                Are you sure you want to delete interface <strong>{{interfaceDelete.name}} ({{interfaceDelete.id}})</strong>?
              </p>
              <p class="text-sm text-red-600 dark:text-red-400 mt-1">
                This will permanently delete the interface and <strong>all {{ interfaceDelete.disableRoutes ? 'peers' : 'clients' }} ({{ interfaceDelete.peerCount || 0 }})</strong>. This action cannot be undone.
              </p>
            </div>
          </div>
        </div>
      </div>
      <div class="bg-gray-50 dark:bg-neutral-600 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
        <button type="button" @click="confirmDeleteInterface()"
          class="button-danger w-full inline-flex justify-center rounded-md border shadow-sm px-4 py-2 text-base font-medium focus:outline-none sm:ml-3 sm:w-auto sm:text-sm">
          Delete Interface
        </button>
        <button type="button" @click="interfaceDelete = null"
          class="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 dark:border-neutral-500 shadow-sm px-4 py-2 bg-white dark:bg-neutral-500 text-base font-medium text-gray-700 dark:text-neutral-50 hover:bg-gray-50 dark:hover:bg-neutral-600 focus:outline-none sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm modal-action modal-action-cancel">
          Cancel
        </button>
      </div>
    </div>
  </div>
</div>
</template>
