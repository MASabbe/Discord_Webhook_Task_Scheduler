import { Module } from '@nestjs/common';
import axios from 'axios';
import { DISCORD_HTTP_CLIENT, DiscordService } from './discord.service';

@Module({
  providers: [
    {
      provide: DISCORD_HTTP_CLIENT,
      useFactory: () => axios.create(),
    },
    DiscordService,
  ],
  exports: [DiscordService],
})
export class DiscordModule {}
