-- GUARDX Seed Data (Idempotent)
DO $$
DECLARE
  v_soc_green uuid;
  v_soc_royal uuid;
  v_soc_sunrise uuid;
  v_soc_dream uuid;
  v_admin_id uuid;
  v_incharge_id uuid;
  v_guard1_id uuid;
  v_res_sandeep uuid;
  v_res_neha uuid;
  v_res_rohit uuid;
  v_res_pooja uuid;
  v_gate_main uuid;
  v_gate_service uuid;
  v_gate_parking uuid;
BEGIN
  -- Skip if already seeded
  IF EXISTS (SELECT 1 FROM public.societies WHERE name = 'Green Park') THEN
    RETURN;
  END IF;

  -- Societies
  INSERT INTO public.societies (name, location, total_flats, subscription_plan, subscription_status, monthly_fee)
  VALUES ('Green Park', 'Sector 45, Noida', 320, 'Enterprise', 'Active', 5999.00) RETURNING id INTO v_soc_green;

  INSERT INTO public.societies (name, location, total_flats, subscription_plan, subscription_status, monthly_fee)
  VALUES ('Royal Residency', 'Whitefield, Bengaluru', 480, 'Premium', 'Active', 4499.00) RETURNING id INTO v_soc_royal;

  INSERT INTO public.societies (name, location, total_flats, subscription_plan, subscription_status, monthly_fee)
  VALUES ('Sunrise Heights', 'Baner, Pune', 240, 'Standard', 'Pending', 2999.00) RETURNING id INTO v_soc_sunrise;

  INSERT INTO public.societies (name, location, total_flats, subscription_plan, subscription_status, monthly_fee)
  VALUES ('Dream City', 'Powai, Mumbai', 600, 'Enterprise', 'Active', 5999.00) RETURNING id INTO v_soc_dream;

  -- Super Admin (Login: admin@guardx.app or 9999999999 / admin123)
  SELECT id INTO v_admin_id FROM public.guardx_create_user(
    NULL, 'super_admin', 'Super Admin', '9999999999', 'admin@guardx.app', NULL, NULL, 'admin123'
  );

  -- Society Incharges (Login: 9810000001 / 123456)
  SELECT id INTO v_incharge_id FROM public.guardx_create_user(
    v_soc_green, 'incharge', 'Amit Sharma', '9810000001', 'amit@greenpark.in', 'Admin Office', 'G-01', '123456'
  );
  PERFORM public.guardx_create_user(v_soc_royal, 'incharge', 'Vikash Singh', '9810000002', 'vikash@royalresidency.in', 'Admin Office', 'G-01', '123456');
  PERFORM public.guardx_create_user(v_soc_sunrise, 'incharge', 'Rohit Kumar', '9810000003', 'rohit@sunriseheights.in', 'Admin Office', 'G-01', '123456');
  PERFORM public.guardx_create_user(v_soc_dream, 'incharge', 'Pooja Mehta', '9810000004', 'pooja@dreamcity.in', 'Admin Office', 'G-01', '123456');

  -- Security Guards (Login: 9820000001 / 123456)
  SELECT id INTO v_guard1_id FROM public.guardx_create_user(
    v_soc_green, 'guard', 'Rakesh Kumar', '9820000001', 'rakesh@guardx.app', 'A Block', 'Main Gate', '123456'
  );
  PERFORM public.guardx_create_user(v_soc_green, 'guard', 'Suresh Patel', '9820000002', 'suresh@guardx.app', 'B Block', 'Service Gate', '123456');
  PERFORM public.guardx_create_user(v_soc_green, 'guard', 'Mohan Singh', '9820000003', 'mohan@guardx.app', 'C Block', 'Parking Gate', '123456');
  PERFORM public.guardx_create_user(v_soc_royal, 'guard', 'Deepak Yadav', '9820000004', 'deepak@guardx.app', 'D Block', 'Main Gate', '123456');

  -- Residents (Login: 9876543210 / 123456)
  SELECT id INTO v_res_sandeep FROM public.guardx_create_user(
    v_soc_green, 'resident', 'Sandeep Sah', '9876543210', 'sandeep@guardx.app', 'A Block', '101', '123456'
  );
  SELECT id INTO v_res_neha FROM public.guardx_create_user(
    v_soc_green, 'resident', 'Neha Sharma', '9876543211', 'neha@guardx.app', 'A Block', '301', '123456'
  );
  SELECT id INTO v_res_rohit FROM public.guardx_create_user(
    v_soc_green, 'resident', 'Rohit Verma', '9876543212', 'rohit@guardx.app', 'B Block', '202', '123456'
  );
  SELECT id INTO v_res_pooja FROM public.guardx_create_user(
    v_soc_green, 'resident', 'Pooja Gupta', '9876543213', 'pooja@guardx.app', 'C Block', '303', '123456'
  );
  PERFORM public.guardx_create_user(v_soc_green, 'resident', 'Amit Singh', '9876543214', 'amit.singh@guardx.app', 'B Block', '304', '123456');

  -- Gates for Green Park
  INSERT INTO public.gates (society_id, name, is_active) VALUES (v_soc_green, 'Main Gate', true) RETURNING id INTO v_gate_main;
  INSERT INTO public.gates (society_id, name, is_active) VALUES (v_soc_green, 'Service Gate', true) RETURNING id INTO v_gate_service;
  INSERT INTO public.gates (society_id, name, is_active) VALUES (v_soc_green, 'Parking Gate', true) RETURNING id INTO v_gate_parking;
  INSERT INTO public.gates (society_id, name, is_active) VALUES (v_soc_royal, 'North Main Gate', true);
  INSERT INTO public.gates (society_id, name, is_active) VALUES (v_soc_royal, 'South Gate', true);

  -- Visitors (Live Inside, Pending Approval, Delivery History, Exited)
  INSERT INTO public.visitors (society_id, gate_id, guard_id, resident_id, visitor_name, mobile, category, delivery_company, block_name, flat_number, purpose, status, entry_time)
  VALUES
    (v_soc_green, v_gate_main, v_guard1_id, v_res_sandeep, 'Rahul Kumar', '9876501111', 'Delivery Boy', 'Amazon', 'A Block', '101', 'Parcel Delivery', 'Inside', now() - interval '25 minutes'),
    (v_soc_green, v_gate_service, v_guard1_id, v_res_rohit, 'Vikash Singh', '9876502222', 'Worker', NULL, 'B Block', '202', 'AC Repair', 'Inside', now() - interval '50 minutes'),
    (v_soc_green, v_gate_main, v_guard1_id, v_res_pooja, 'Suresh Yadav', '9876503333', 'Worker', NULL, 'B Block', '201', 'Plumbing Maintenance', 'Inside', now() - interval '15 minutes'),
    (v_soc_green, v_gate_main, v_guard1_id, v_res_sandeep, 'Ravi Verma', '9876504444', 'Delivery Boy', 'Flipkart', 'A Block', '101', 'Electronics Package', 'Pending', now() - interval '4 minutes');

  INSERT INTO public.visitors (society_id, gate_id, guard_id, resident_id, visitor_name, mobile, category, delivery_company, block_name, flat_number, purpose, status, entry_time, exit_time)
  VALUES
    (v_soc_green, v_gate_main, v_guard1_id, v_res_sandeep, 'Arjun Das', '9876505555', 'Delivery Boy', 'Zomato', 'A Block', '101', 'Food Delivery', 'Out', now() - interval '5 hours', now() - interval '4 hours 48 minutes'),
    (v_soc_green, v_gate_main, v_guard1_id, v_res_sandeep, 'Manoj Tiwari', '9876506666', 'Delivery Boy', 'Amazon', 'A Block', '101', 'Home Essentials', 'Out', now() - interval '1 day 2 hours', now() - interval '1 day 1 hour 50 minutes'),
    (v_soc_green, v_gate_service, v_guard1_id, v_res_pooja, 'Sunita Devi', '9876507777', 'Maid', NULL, 'C Block', '303', 'Daily Housekeeping', 'Out', now() - interval '3 hours', now() - interval '1 hour'),
    (v_soc_green, v_gate_main, v_guard1_id, v_res_neha, 'Rohit Sharma', '9876508888', 'Guest', NULL, 'A Block', '301', 'Family Visit', 'Out', now() - interval '2 days', now() - interval '2 days' + interval '3 hours'),
    (v_soc_green, v_gate_parking, v_guard1_id, v_res_rohit, 'Karan Malhotra', '9876509999', 'Cab', NULL, 'B Block', '202', 'Airport Drop', 'Out', now() - interval '3 days', now() - interval '3 days' + interval '20 minutes');

  -- Blocked / Allowed Persons
  INSERT INTO public.blocked_persons (society_id, full_name, mobile, reason, status, blocked_by)
  VALUES
    (v_soc_green, 'Ramesh Mehta', '9876512345', 'Unauthorized solicitation / Spamming', 'Blocked', v_incharge_id),
    (v_soc_green, 'Ajay Kumar', '9876523210', 'Security Risk - Unverified Entry Attempt', 'Blocked', v_incharge_id),
    (v_soc_green, 'Prakash Nair', '9876534567', 'Verified Courier Supervisor', 'Allowed', v_incharge_id);

  -- Complaints
  INSERT INTO public.complaints (society_id, resident_id, flat_label, category, description, status)
  VALUES
    (v_soc_green, v_res_sandeep, 'A Block - 101', 'Security Issue', 'Service gate intercom speaker volume is too low during night shift.', 'Open'),
    (v_soc_green, v_res_neha, 'A Block - 301', 'Delivery Issue', 'Delivery executive was not logged at parking gate yesterday evening.', 'In Progress');

  -- Notifications
  INSERT INTO public.notifications (society_id, target_role, target_user_id, title, message, type, is_read)
  VALUES
    (v_soc_green, 'resident', v_res_sandeep, 'New Visitor at A Block', 'Ravi Verma (Flipkart Delivery) is waiting at Main Gate for A Block - 101.', 'delivery', false),
    (v_soc_green, 'resident', v_res_sandeep, 'Delivery Boy at A Block', 'Rahul Kumar (Amazon) entered for A Block - 101.', 'visitor', false),
    (v_soc_green, 'incharge', NULL, 'Alert: Blocked Person Flagged', 'Ramesh Mehta (9876512345) is on the active block list.', 'alert', false),
    (v_soc_green, 'all', NULL, 'Visitor Exit at C Block', 'Sunita Devi exited via Service Gate.', 'exit', true);

  -- Payments & Billing
  INSERT INTO public.payments (society_id, plan_name, amount, status, billing_date)
  VALUES
    (v_soc_green, 'Enterprise', 5999.00, 'Paid', CURRENT_DATE - 5),
    (v_soc_royal, 'Premium', 4499.00, 'Paid', CURRENT_DATE - 10),
    (v_soc_sunrise, 'Standard', 2999.00, 'Pending', CURRENT_DATE - 2),
    (v_soc_dream, 'Enterprise', 5999.00, 'Paid', CURRENT_DATE - 12);
END $$;
