import Swal from 'sweetalert2';

export async function showConfirmDialog({
  title,
  text,
  confirmButtonText = 'Confirm',
  cancelButtonText = 'Cancel',
  variant = 'danger',
}) {
  const confirmButtonColor =
    variant === 'danger' ? '#dc3545' : variant === 'warning' ? '#d97706' : '#0d6efd';

  const result = await Swal.fire({
    title,
    text,
    icon: variant === 'danger' ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    confirmButtonColor,
    cancelButtonColor: '#6c757d',
    reverseButtons: true,
    focusCancel: variant === 'danger',
    buttonsStyling: true,
  });

  return result.isConfirmed;
}
