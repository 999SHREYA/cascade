# NestJS → Express interview map

Cascade uses **NestJS** (default adapter = **Express**). Use this when interviews ask Express questions.

| Nest concept | Express equivalent | Cascade location |
|---|---|---|
| `Controller` + `@Get/@Post` | `router.get/post` | `apps/api/src/**/**.controller.ts` |
| `Injectable` service | Plain service module / class | `*.service.ts` |
| `Module` | Feature folder + wiring in `app.js` | `*.module.ts` |
| DI container | Manual `new` / factory | Nest providers |
| `Guard` | Auth middleware | `JwtAuthGuard`, `OrgRolesGuard` |
| `Pipe` (validation) | Middleware / manual Joi/Zod | `ZodValidationPipe` |
| `Interceptor` | Middleware wrapping `next()` | logging / transform later |
| `ExceptionFilter` | Central error middleware | `HttpExceptionFilter` |
| JWT strategy | `passport-jwt` / manual verify | `identity/auth/jwt.strategy.ts` |
| Refresh cookie | `res.cookie` + rotate hash in DB | `AuthService.issueTokens` / `refresh` |
| `ConfigModule` | `dotenv` + `process.env` | `AppModule` |
| Global prefix `/v1` | `app.use('/v1', router)` | `main.ts` |

## Talking point (30 seconds)

> Nest sits on Express. Controllers become routes; guards/pipes are structured middleware; modules replace ad-hoc folder wiring so a team can own Identity vs Work without merge chaos.

## If they ask you to write Express

You can still sketch:

```js
app.post('/v1/auth/login', validate(loginSchema), async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
```

Same flow as a Nest controller calling `AuthService`.
