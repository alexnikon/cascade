<script setup>
defineOptions({ compatConfig: { MODE: 3 } });
defineProps([
  'addUserForm', 'createUser',
]);
const showAddUserModal = defineModel('showAddUserModal');
</script>

<template>
<div class="modal-overlay">
  <div class="modal-panel modal-panel-sm bg-white dark:bg-neutral-700">
    <div class="modal-header">
      <h3 class="text-lg font-semibold dark:text-neutral-100">Add User</h3>
    </div>
    <div class="modal-body">
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Username</label>
        <input v-model="addUserForm.username" type="text" placeholder="username"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm" />
      </div>
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Password</label>
        <input v-model="addUserForm.password" type="password" placeholder="Password"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm" />
      </div>
      <div>
        <label class="block text-sm font-medium dark:text-neutral-300 mb-1">Confirm Password</label>
        <input v-model="addUserForm.passwordConfirm" type="password" placeholder="Confirm password"
          class="w-full px-3 py-2 border rounded dark:bg-neutral-600 dark:border-neutral-500 dark:text-neutral-200 text-sm"
          @keyup.enter="createUser()" />
      </div>
    </div>
    <div class="modal-footer">
      <button @click="showAddUserModal = false"
        class="px-4 py-2 text-sm border dark:border-neutral-500 text-gray-600 dark:text-neutral-300 rounded transition modal-action modal-action-cancel">
        Cancel
      </button>
      <button @click="createUser()"
        class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm font-medium transition">
        Create User
      </button>
    </div>
  </div>
</div>
</template>
