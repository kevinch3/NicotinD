import {
  applicationConfig,
  componentWrapperDecorator,
  type Meta,
  type StoryObj,
} from '@storybook/angular-vite';
import { DiscoverTileComponent } from './discover-tile.component';
import { storyProviders } from '../../../stories/support/story-providers';

const meta: Meta<DiscoverTileComponent> = {
  title: 'Components/DiscoverTile',
  component: DiscoverTileComponent,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'One suggested artist on Get → Discover: the Add tab’s album card for its most-listened release, unchanged, with More and Not interested under it. Nothing is fetched until Get is pressed.',
      },
    },
  },
  decorators: [
    applicationConfig({ providers: storyProviders() }),
    componentWrapperDecorator((story) => `<div style="width: 10rem">${story}</div>`),
  ],
  args: {
    suggestion: {
      mbid: '3f8a5e5b-c24b-4068-9f1c-afad8829e06b',
      name: 'Soda Stereo',
      because: [{ id: 'a1', name: 'Fito Páez' }],
      genres: ['rock', 'new wave'],
      albums: [
        {
          foreignAlbumId: 'rg-1',
          title: 'Canción animal',
          artistName: 'Soda Stereo',
          artistMbid: '3f8a5e5b-c24b-4068-9f1c-afad8829e06b',
          year: '1990',
          albumType: 'Album',
          secondaryTypes: [],
          trackCount: 0,
          listenCount: 91000,
        },
      ],
    },
    status: { phase: 'idle' },
  },
};

export default meta;
type Story = StoryObj<DiscoverTileComponent>;

/** Waiting for a tap: Get, More and Not interested. */
export const Idle: Story = {};

/** Lidarr is resolving the release before the hunt starts. */
export const Preparing: Story = { args: { preparing: true } };

/** The hunt is downloading it. */
export const Downloading: Story = {
  args: { status: { phase: 'job', stage: 'downloading', jobId: 'j1', delivered: 4, expected: 10 } },
};
