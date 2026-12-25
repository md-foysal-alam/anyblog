// Copyright 2026 Foysal Alam Rohan

// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { Router } from "express";

import verifySession from "../controllers/auth/verifySession/verifySession.ts";
import {
    authLimiter,
    forgotLimiter,
    identifierLimiter,
    otpLimiter,
} from "../middlewares/rateLimit.ts";
import validate from "../middlewares/validate.ts";
import {
    ForgotPasswordInput,
    ResetPasswordInput,
    SigninInput,
    SignupInput,
    VerifyEmailInput,
    VerifyOtpInput,
    IdParam,
    RevokeSessionsQuery,
    DeleteAccountInput,
} from "../schemas/api.schemas.ts";

import Signup from "../controllers/auth/signup/signup.ts";
import Signin from "../controllers/auth/signin/auth.signin.ts";
import VerifySigninOtp from "../controllers/auth/signin/auth.verifySigninOtp.ts";
import ForgotPassword from "../controllers/auth/forgotPass/auth.forgotPass.ts";
import ResetPassword from "../controllers/auth/resetPass/auth.resetPass.ts";
import VerifyEmail from "../controllers/auth/verifyEmail/verifyEmail.ts";
import Logout from "../controllers/auth/logout/logout.ts";
import Me from "../controllers/auth/me/me.ts";
import SessionsController from "../controllers/auth/sessions/sessions.controller.ts";
import AccountController from "../controllers/auth/account/account.controller.ts";

const router = Router();

router.post(
    "/signup",
    authLimiter,
    identifierLimiter,
    validate({ body: SignupInput }),
    Signup.Signup,
);
router.post(
    "/signin",
    authLimiter,
    identifierLimiter,
    validate({ body: SigninInput }),
    Signin.Signin,
);
router.post(
    "/signin/verify-otp",
    otpLimiter,
    identifierLimiter,
    validate({ body: VerifyOtpInput }),
    VerifySigninOtp.VerifySigninOtp,
);
router.post(
    "/forgot-password",
    forgotLimiter,
    identifierLimiter,
    validate({ body: ForgotPasswordInput }),
    ForgotPassword.ForgotPassword,
);
router.post(
    "/reset-password",
    otpLimiter,
    identifierLimiter,
    validate({ body: ResetPasswordInput }),
    ResetPassword.ResetPassword,
);
router.post(
    "/verify-email",
    otpLimiter,
    validate({ body: VerifyEmailInput }),
    VerifyEmail.VerifyEmail,
);

router.get("/me", verifySession, Me.Me);
router.delete(
    "/me",
    verifySession,
    validate({ body: DeleteAccountInput }),
    AccountController.deleteAccount,
);
router.post("/logout", Logout.Logout);
router.get("/sessions", verifySession, SessionsController.listSessions);
router.delete(
    "/sessions",
    verifySession,
    validate({ query: RevokeSessionsQuery }),
    SessionsController.revokeAllSessions,
);
router.delete(
    "/sessions/:id",
    verifySession,
    validate({ params: IdParam }),
    SessionsController.revokeSession,
);

export default router;
