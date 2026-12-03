UPDATE customer_app_state
SET state_json = JSON_SET(state_json, '$.usersDatabase', JSON_ARRAY())
WHERE JSON_TYPE(JSON_EXTRACT(state_json, '$.usersDatabase')) = 'ARRAY';
