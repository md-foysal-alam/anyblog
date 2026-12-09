// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { Router } from "express";
import verifySession from "../controllers/auth/verifySession/verifySession.ts";
import {
    authLimiter,
    otpLimiter,
    forgotLimiter,
} from "../middlewares/rateLimit.ts";

import Signup from "../controllers/auth/signup/signup.ts";
import Signin from "../controllers/auth/signin/auth.signin.ts";
import VerifySigninOtp from "../controllers/auth/signin/auth.verifySigninOtp.ts";
import ForgotPassword from "../controllers/auth/forgotPass/auth.forgotPass.ts";
import ResetPassword from "../controllers/auth/resetPass/auth.resetPass.ts";
import VerifyEmail from "../controllers/auth/verifyEmail/verifyEmail.ts";
import Logout from "../controllers/auth/logout/logout.ts";
import Me from "../controllers/auth/me/me.ts";

const router = Router();

router.post("/signup", authLimiter, Signup.Signup);
router.post("/signin", authLimiter, Signin.Signin);
router.post("/signin/verify-otp", otpLimiter, VerifySigninOtp.VerifySigninOtp);
router.post("/forgot-password", forgotLimiter, ForgotPassword.ForgotPassword);
router.post("/reset-password", otpLimiter, ResetPassword.ResetPassword);
router.post("/verify-email", VerifyEmail.VerifyEmail);
router.get("/verify-email", VerifyEmail.VerifyEmail);

router.get("/me", verifySession, Me.Me);
router.post("/logout", Logout.Logout);

export default router;