const { z } = require('zod');

const idempotencyHeaderSchema = z.object({
  'x-idempotency-key': z.string({
    required_error: 'X-Idempotency-Key header is required for mutating operations'
  }).min(1, 'X-Idempotency-Key cannot be empty').max(255, 'X-Idempotency-Key is too long')
}).passthrough();

const creditSchema = z.object({
  params: z.object({
    playerId: z.string().min(1, 'playerId is required').max(255),
  }),
  body: z.object({
    amount: z.number({
      required_error: 'amount is required',
      invalid_type_error: 'amount must be a number'
    })
      .int('amount must be an integer')
      .positive('amount must be greater than 0')
      .max(Number.MAX_SAFE_INTEGER, 'amount exceeds maximum limit'),
    reason: z.string({
      required_error: 'reason is required'
    }).min(1, 'reason cannot be empty').max(1000)
  })
});

const purchaseSchema = z.object({
  params: z.object({
    playerId: z.string().min(1, 'playerId is required').max(255),
  }),
  body: z.object({
    itemId: z.string({
      required_error: 'itemId is required'
    }).min(1, 'itemId cannot be empty').max(255),
    price: z.number({
      required_error: 'price is required',
      invalid_type_error: 'price must be a number'
    })
      .int('price must be an integer')
      .positive('price must be greater than 0')
      .max(Number.MAX_SAFE_INTEGER, 'price exceeds maximum limit')
  })
});

const claimRewardSchema = z.object({
  params: z.object({
    rewardId: z.string().min(1, 'rewardId is required').max(255),
  }),
  body: z.object({
    playerId: z.string({
      required_error: 'playerId is required'
    }).min(1, 'playerId cannot be empty').max(255),
  })
});

const getWalletSchema = z.object({
  params: z.object({
    playerId: z.string().min(1, 'playerId is required').max(255),
  })
});

const validate = (schema, validateHeaders = false) => {
  return async (req, res, next) => {
    try {
      if (validateHeaders) {
        idempotencyHeaderSchema.parse(req.headers);
      }

      const dataToValidate = {
        params: req.params,
        body: req.body,
        query: req.query
      };
      
      const parsed = schema.parse(dataToValidate);
      
      req.params = parsed.params;
      req.body = parsed.body;
      req.query = parsed.query;
      
      next();
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          error: 'Validation Error',
          details: err.errors.map(e => ({
            field: e.path.join('.'),
            message: e.message
          }))
        });
      }
      next(err);
    }
  };
};

module.exports = {
  validate,
  creditSchema,
  purchaseSchema,
  claimRewardSchema,
  getWalletSchema,
};
