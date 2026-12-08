-- Match the unique conflict target used by useWebPush and allow the same
-- browser/device token to be associated with more than one user account.
-- RLS still limits each authenticated user to their own push_devices rows.
ALTER TABLE public.push_devices
  DROP CONSTRAINT IF EXISTS push_devices_device_token_key;

ALTER TABLE public.push_devices
  ADD CONSTRAINT push_devices_user_device_token_key
  UNIQUE (user_id, device_token);
